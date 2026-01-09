import { createClient } from '@supabase/supabase-js';
import { getWeeklyChallenge } from '../lib/challenges/weeklyChallenge.js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function testWeeklyAPI() {
  console.log('=== Testing Weekly Challenge API ===\n');

  try {
    const result = await getWeeklyChallenge(supabase);

    console.log('API Result:');
    console.log('- Challenge found:', result.challenge ? 'YES' : 'NO');
    console.log('- Challenge ID:', result.challenge?.id || 'N/A');
    console.log('- Challenge name:', result.challenge?.name || 'N/A');
    console.log('- Matches count:', result.challenge?.matches_count || 0);
    console.log('- Participants:', result.challenge?.participants_count || 0);
    console.log('\nDebug Info:');
    console.log('- API Status:', result.debug.api_status);
    console.log('- Week Start:', result.debug.week_start);
    console.log('- Week End:', result.debug.week_end);
    console.log('- Challenge found in DB:', result.debug.challenge_found);
    console.log('- Challenge matches count:', result.debug.challenge_matches_count);
    console.log('- Response time:', result.debug.response_time_ms, 'ms');
    console.log('- Error:', result.debug.last_error_message || 'None');
  } catch (error) {
    console.error('Error calling getWeeklyChallenge:', error);
  }
}

testWeeklyAPI().catch(console.error);
