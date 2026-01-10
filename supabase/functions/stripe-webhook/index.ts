import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Stripe from 'npm:stripe@17.7.0';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';

const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY');
const stripeWebhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');

console.log('[stripe-webhook] Initializing...');
console.log('[stripe-webhook] Stripe key exists:', !!stripeSecret);
console.log('[stripe-webhook] Webhook secret exists:', !!stripeWebhookSecret);

if (!stripeSecret) {
  console.error('[stripe-webhook] CRITICAL: STRIPE_SECRET_KEY not configured!');
}

if (!stripeWebhookSecret) {
  console.error('[stripe-webhook] CRITICAL: STRIPE_WEBHOOK_SECRET not configured!');
}

const stripe = new Stripe(stripeSecret!, {
  appInfo: {
    name: 'EazyBet Premium',
    version: '1.0.0',
  },
});

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  try {
    console.log('[stripe-webhook] Request received:', req.method);

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204 });
    }

    if (req.method !== 'POST') {
      console.error('[stripe-webhook] Invalid method:', req.method);
      return new Response('Method not allowed', { status: 405 });
    }

    const signature = req.headers.get('stripe-signature');

    if (!signature) {
      console.error('[stripe-webhook] No signature found in headers');
      return new Response('No signature found', { status: 400 });
    }

    const body = await req.text();
    console.log('[stripe-webhook] Body length:', body.length);

    let event: Stripe.Event;

    try {
      event = await stripe.webhooks.constructEventAsync(body, signature, stripeWebhookSecret!);
      console.log('[stripe-webhook] Event verified:', event.type);
    } catch (error: any) {
      console.error('[stripe-webhook] Signature verification failed:', error.message);
      return new Response(`Webhook signature verification failed: ${error.message}`, { status: 400 });
    }

    console.log('[stripe-webhook] Processing event:', event.type);
    EdgeRuntime.waitUntil(handleEvent(event));

    return Response.json({ received: true });
  } catch (error: any) {
    console.error('[stripe-webhook] Unexpected error:', error.message);
    console.error('[stripe-webhook] Error stack:', error.stack);
    return Response.json({ error: error.message }, { status: 500 });
  }
});

async function handleEvent(event: Stripe.Event) {
  console.log('[stripe-webhook] handleEvent called for:', event.type);

  const stripeData = event?.data?.object ?? {};

  if (!stripeData) {
    console.log('[stripe-webhook] No stripe data in event');
    return;
  }

  // Handle subscription-specific events
  if (event.type === 'customer.subscription.updated' ||
      event.type === 'customer.subscription.deleted' ||
      event.type === 'customer.subscription.created') {
    const subscription = stripeData as Stripe.Subscription;
    console.log('[stripe-webhook] Processing subscription event:', event.type, 'Status:', subscription.status);
    await syncCustomerFromStripe(subscription.customer as string);
    return;
  }

  // Handle invoice payment failures
  if (event.type === 'invoice.payment_failed') {
    const invoice = stripeData as Stripe.Invoice;
    console.log('[stripe-webhook] Payment failed for customer:', invoice.customer);
    await syncCustomerFromStripe(invoice.customer as string);
    return;
  }

  if (!('customer' in stripeData)) {
    console.log('[stripe-webhook] No customer in stripe data');
    return;
  }

  if (event.type === 'payment_intent.succeeded' && event.data.object.invoice === null) {
    console.log('[stripe-webhook] Ignoring payment_intent.succeeded without invoice');
    return;
  }

  const { customer: customerId } = stripeData;

  if (!customerId || typeof customerId !== 'string') {
    console.error('[stripe-webhook] No valid customer ID:', JSON.stringify(event));
    return;
  }

  console.log('[stripe-webhook] Processing for customer:', customerId);

  let isSubscription = true;

  if (event.type === 'checkout.session.completed') {
    const { mode } = stripeData as Stripe.Checkout.Session;
    isSubscription = mode === 'subscription';
    console.log('[stripe-webhook] Checkout session type:', mode);
  }

  const { mode, payment_status } = stripeData as Stripe.Checkout.Session;

  if (isSubscription) {
    console.log('[stripe-webhook] Processing subscription for customer:', customerId);
    await syncCustomerFromStripe(customerId);
  } else if (mode === 'payment' && payment_status === 'paid') {
    console.log('[stripe-webhook] Processing one-time payment for customer:', customerId);

    try {
      const {
        id: checkout_session_id,
        payment_intent,
        amount_subtotal,
        amount_total,
        currency,
      } = stripeData as Stripe.Checkout.Session;

      console.log('[stripe-webhook] Inserting order:', checkout_session_id);

      const { error: orderError } = await supabase.from('stripe_orders').insert({
        checkout_session_id,
        payment_intent_id: payment_intent,
        customer_id: customerId,
        amount_subtotal,
        amount_total,
        currency,
        payment_status,
        status: 'completed',
      });

      if (orderError) {
        console.error('[stripe-webhook] Error inserting order:', orderError);
        return;
      }

      console.log('[stripe-webhook] Order inserted, finding user...');

      const { data: customerData, error: customerError } = await supabase
        .from('stripe_customers')
        .select('user_id')
        .eq('customer_id', customerId)
        .maybeSingle();

      if (customerError || !customerData) {
        console.error('[stripe-webhook] Error finding user for customer:', customerError);
        return;
      }

      console.log('[stripe-webhook] Found user:', customerData.user_id);
      console.log('[stripe-webhook] Updating premium status with 30-day expiration...');

      // Calculate premium expiration: 30 days from now
      const premiumUntil = new Date();
      premiumUntil.setDate(premiumUntil.getDate() + 30);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          is_premium: true,
          premium_until: premiumUntil.toISOString()
        })
        .eq('id', customerData.user_id);

      if (updateError) {
        console.error('[stripe-webhook] Error updating premium status:', updateError);
      } else {
        console.log('[stripe-webhook] SUCCESS: User', customerData.user_id, 'is now premium until', premiumUntil.toISOString());
      }

      console.log('[stripe-webhook] Successfully processed one-time payment for session:', checkout_session_id);
    } catch (error: any) {
      console.error('[stripe-webhook] Error processing one-time payment:', error.message);
      console.error('[stripe-webhook] Error stack:', error.stack);
    }
  } else {
    console.log('[stripe-webhook] Event not processed. Mode:', mode, 'Payment status:', payment_status);
  }
}

async function syncCustomerFromStripe(customerId: string) {
  try {
    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      limit: 1,
      status: 'all',
      expand: ['data.default_payment_method'],
    });

    if (subscriptions.data.length === 0) {
      console.info(`No subscriptions found for customer: ${customerId}`);
      const { error: noSubError } = await supabase.from('stripe_subscriptions').upsert(
        {
          customer_id: customerId,
          subscription_status: 'not_started',
        },
        {
          onConflict: 'customer_id',
        },
      );

      if (noSubError) {
        console.error('Error updating subscription status:', noSubError);
        throw new Error('Failed to update subscription status in database');
      }

      // No subscription = remove premium
      const { data: customerData } = await supabase
        .from('stripe_customers')
        .select('user_id')
        .eq('customer_id', customerId)
        .maybeSingle();

      if (customerData) {
        await supabase
          .from('profiles')
          .update({ is_premium: false })
          .eq('id', customerData.user_id);
        console.log('[stripe-webhook] Removed premium for user (no subscription):', customerData.user_id);
      }

      return;
    }

    const subscription = subscriptions.data[0];

    const { error: subError } = await supabase.from('stripe_subscriptions').upsert(
      {
        customer_id: customerId,
        subscription_id: subscription.id,
        price_id: subscription.items.data[0].price.id,
        current_period_start: subscription.current_period_start,
        current_period_end: subscription.current_period_end,
        cancel_at_period_end: subscription.cancel_at_period_end,
        ...(subscription.default_payment_method && typeof subscription.default_payment_method !== 'string'
          ? {
              payment_method_brand: subscription.default_payment_method.card?.brand ?? null,
              payment_method_last4: subscription.default_payment_method.card?.last4 ?? null,
            }
          : {}),
        status: subscription.status,
      },
      {
        onConflict: 'customer_id',
      },
    );

    if (subError) {
      console.error('Error syncing subscription:', subError);
      throw new Error('Failed to sync subscription in database');
    }

    // Update user premium status based on subscription status
    const isPremiumActive = ['active', 'trialing'].includes(subscription.status);
    console.log('[stripe-webhook] Subscription status:', subscription.status, 'Is premium active:', isPremiumActive);

    const { data: customerData, error: customerError } = await supabase
      .from('stripe_customers')
      .select('user_id')
      .eq('customer_id', customerId)
      .maybeSingle();

    if (customerError || !customerData) {
      console.error('[stripe-webhook] Error finding user for subscription:', customerError);
    } else {
      // Calculate premium expiration based on subscription period
      let premiumUntil = null;
      if (isPremiumActive && subscription.current_period_end) {
        premiumUntil = new Date(subscription.current_period_end * 1000).toISOString();
      }

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          is_premium: isPremiumActive,
          premium_until: premiumUntil
        })
        .eq('id', customerData.user_id);

      if (updateError) {
        console.error('[stripe-webhook] Error updating premium status for subscription:', updateError);
      } else {
        console.log('[stripe-webhook] Updated premium status to', isPremiumActive, 'until', premiumUntil, 'for user', customerData.user_id);
      }
    }

    console.info(`Successfully synced subscription for customer: ${customerId}`);
  } catch (error) {
    console.error(`Failed to sync subscription for customer ${customerId}:`, error);
    throw error;
  }
}