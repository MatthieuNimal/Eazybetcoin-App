/*
  # Enable Email Confirmation Requirement - Configuration Guide

  1. Critical Setup Required
    This migration documents the required Supabase Auth configuration.
    You MUST enable email confirmation in your Supabase Dashboard.

  2. Steps to Enable Email Confirmation:
    
    a) Go to Supabase Dashboard -> Authentication -> Email Templates
    
    b) Ensure "Confirm signup" template is configured with:
       - Subject: "Confirme ton adresse email"
       - Body should include {{ .ConfirmationURL }} link
    
    c) Go to Authentication -> Settings -> Email Auth
       - Set "Enable email confirmations" to ON
       - This ensures users must confirm email before login
    
    d) Configure email provider:
       - For production: Use a custom SMTP provider (SendGrid, AWS SES, etc.)
       - For development: Supabase's built-in email works but may be slow
  
  3. How It Works:
    
    a) User Registration:
       - User signs up with email, password, username, and optional referrer_id
       - Supabase sends confirmation email automatically
       - User account is created but cannot login until email is confirmed
       - referrer_id is stored in user metadata
    
    b) Email Confirmation:
       - User clicks link in email
       - Supabase confirms the email (sets email_confirmed_at)
       - User is redirected to /auth page
       - Profile is created via handle_new_user trigger with referrer_id
    
    c) First Login:
       - User logs in with email and password
       - System checks email_confirmed_at is not null
       - If referrer_id exists and rewards not claimed:
         - Calls process_referral_rewards_on_login function
         - Awards 10 diamonds to both referrer and referred user
         - Creates friendship between them
         - Marks referral_reward_claimed = true
       - User can now use the app
  
  4. Security Benefits:
    - Verifies user owns the email address
    - Prevents spam and fake accounts
    - Ensures valid email for password resets
    - Required for production use
  
  5. Testing:
    - For testing, you can manually confirm emails via SQL:
      UPDATE auth.users SET email_confirmed_at = NOW() WHERE email = 'test@example.com';
    - This should only be used for testing, never in production
*/

-- Add a table to track configuration status
CREATE TABLE IF NOT EXISTS system_config_status (
  key text PRIMARY KEY,
  value text NOT NULL,
  description text,
  updated_at timestamptz DEFAULT NOW()
);

-- Document that email confirmation is required
INSERT INTO system_config_status (key, value, description)
VALUES (
  'email_confirmation_required',
  'true',
  'Email confirmation is REQUIRED for all new user registrations. Configure this in Supabase Dashboard -> Authentication -> Settings.'
)
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value,
    description = EXCLUDED.description,
    updated_at = NOW();

-- Add RLS policies for system_config_status (read-only for all)
ALTER TABLE system_config_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read system config"
  ON system_config_status
  FOR SELECT
  TO anon, authenticated
  USING (true);

COMMENT ON TABLE system_config_status IS 'Tracks system configuration status. Email confirmation is REQUIRED for production use.';
