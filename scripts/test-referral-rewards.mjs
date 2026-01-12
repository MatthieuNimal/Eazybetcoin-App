import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables manually
const envPath = join(__dirname, '..', '.env');
const envContent = readFileSync(envPath, 'utf-8');
const envVars = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) {
    envVars[match[1]] = match[2];
  }
});

const supabaseUrl = envVars.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = envVars.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase credentials in .env file');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function testReferralRewards() {
  console.log('🔍 Testing Referral Rewards System\n');

  try {
    // 1. Check if function exists and is callable
    console.log('1️⃣ Testing function existence and permissions...');

    // Try to call with a dummy UUID to see if function is accessible
    const testUserId = '00000000-0000-0000-0000-000000000000';
    const { data: testResult, error: testError } = await supabase
      .rpc('process_referral_rewards_on_login', { p_user_id: testUserId });

    if (testError) {
      console.error('❌ Function call error:', testError);
      console.error('   This means the function might not be accessible to authenticated users');
      return;
    }

    console.log('✅ Function is accessible');
    console.log('   Test result:', JSON.stringify(testResult, null, 2));

    // 2. Check profiles with referrer_id but not claimed
    console.log('\n2️⃣ Checking profiles with pending referral rewards...');
    const { data: pendingProfiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id, username, referrer_id, referral_reward_claimed, diamonds')
      .not('referrer_id', 'is', null)
      .eq('referral_reward_claimed', false);

    if (profilesError) {
      console.error('❌ Error fetching profiles:', profilesError);
      return;
    }

    if (!pendingProfiles || pendingProfiles.length === 0) {
      console.log('ℹ️  No profiles with pending referral rewards found');

      // Show some profiles with referrers for debugging
      const { data: allReferredProfiles } = await supabase
        .from('profiles')
        .select('id, username, referrer_id, referral_reward_claimed, diamonds')
        .not('referrer_id', 'is', null)
        .limit(5);

      console.log('\n📋 Profiles with referrers (for debugging):');
      console.table(allReferredProfiles);
    } else {
      console.log(`✅ Found ${pendingProfiles.length} profile(s) with pending rewards:`);
      console.table(pendingProfiles);

      // 3. Try to process rewards for the first pending profile
      if (pendingProfiles.length > 0) {
        const testProfile = pendingProfiles[0];
        console.log(`\n3️⃣ Testing reward processing for user: ${testProfile.username} (${testProfile.id})`);

        const { data: processResult, error: processError } = await supabase
          .rpc('process_referral_rewards_on_login', { p_user_id: testProfile.id });

        if (processError) {
          console.error('❌ Error processing rewards:', processError);
        } else {
          console.log('✅ Processing result:', JSON.stringify(processResult, null, 2));

          // Check updated profile
          const { data: updatedProfile } = await supabase
            .from('profiles')
            .select('id, username, diamonds, referral_reward_claimed')
            .eq('id', testProfile.id)
            .single();

          console.log('\n📊 Updated profile:');
          console.log(`   Username: ${updatedProfile.username}`);
          console.log(`   Diamonds: ${updatedProfile.diamonds} (was ${testProfile.diamonds})`);
          console.log(`   Claimed: ${updatedProfile.referral_reward_claimed}`);

          // Check friendships
          const { data: friendships } = await supabase
            .from('friendships')
            .select('*')
            .or(`user_id.eq.${testProfile.id},friend_id.eq.${testProfile.id}`);

          console.log(`\n👥 Friendships: ${friendships?.length || 0}`);
          if (friendships && friendships.length > 0) {
            console.table(friendships);
          }
        }
      }
    }

    // 4. Check referral entries
    console.log('\n4️⃣ Checking referral entries...');
    const { data: referrals, error: referralsError } = await supabase
      .from('referrals')
      .select('*')
      .limit(10);

    if (referralsError) {
      console.error('❌ Error fetching referrals:', referralsError);
    } else {
      console.log(`✅ Found ${referrals?.length || 0} referral entries`);
      if (referrals && referrals.length > 0) {
        console.table(referrals);
      }
    }

  } catch (error) {
    console.error('❌ Unexpected error:', error);
  }
}

testReferralRewards();
