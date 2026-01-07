import { readFileSync } from 'fs';

const envContent = readFileSync('.env', 'utf-8');
const supabaseUrl = envContent.match(/NEXT_PUBLIC_SUPABASE_URL=(.+)/)?.[1]?.trim();
const supabaseKey = envContent.match(/NEXT_PUBLIC_SUPABASE_ANON_KEY=(.+)/)?.[1]?.trim();

console.log('🔍 Testing Weekly Challenge API with new structure\n');

async function testAPI() {
  try {
    const response = await fetch('http://localhost:5000/api/challenges/weekly');

    console.log('Status:', response.status);
    console.log('Status Text:', response.statusText);

    if (!response.ok) {
      console.log('\n❌ Response not OK');
      const text = await response.text();
      console.log('Response:', text.substring(0, 500));
      return;
    }

    const data = await response.json();

    console.log('\n📦 Response Structure:');
    console.log('- Has challenge:', !!data.challenge);
    console.log('- Has debug:', !!data.debug);
    console.log('- Has message:', !!data.message);

    if (data.debug) {
      console.log('\n🔍 Debug Info:');
      console.log('- API Status:', data.debug.api_status);
      console.log('- Week Start:', data.debug.week_start);
      console.log('- Week End:', data.debug.week_end);
      console.log('- Leagues Selected:', data.debug.leagues_selected.length);
      console.log('- API Request Count:', data.debug.odds_api_request_count);
      console.log('- Matches Found:', data.debug.matches_found_count);
      console.log('- Challenge Created:', data.debug.challenge_created);
      console.log('- Response Time:', data.debug.response_time_ms + 'ms');

      if (data.debug.last_error_message) {
        console.log('- Error Message:', data.debug.last_error_message);
      }
    }

    if (data.challenge) {
      console.log('\n✅ Challenge Found:');
      console.log('- ID:', data.challenge.id);
      console.log('- Name:', data.challenge.name);
      console.log('- Status:', data.challenge.status);
      console.log('- Matches Count:', data.challenge.matches_count);
      console.log('- Participants:', data.challenge.participants_count);
    } else {
      console.log('\n⚠️ No Challenge:', data.message || 'No challenge available');
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

testAPI();
