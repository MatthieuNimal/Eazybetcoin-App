#!/usr/bin/env node

/**
 * Test script to debug global leaderboard API
 */

const NEXT_API_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:5000';

async function testGlobalLeaderboard() {
  console.log('='.repeat(60));
  console.log('TESTING GLOBAL LEADERBOARD API');
  console.log('='.repeat(60));

  try {
    const url = `${NEXT_API_URL}/api/leaderboard?limit=10&offset=0`;
    console.log('\n📡 Calling API:', url);

    const response = await fetch(url);
    console.log('\n📊 Response status:', response.status);
    console.log('📊 Response headers:', Object.fromEntries(response.headers.entries()));

    const text = await response.text();
    console.log('\n📝 Raw response body:', text);

    let data;
    try {
      data = JSON.parse(text);
    } catch (parseError) {
      console.error('❌ Failed to parse JSON:', parseError.message);
      console.log('Raw text:', text);
      return;
    }

    console.log('\n✅ Parsed JSON:', JSON.stringify(data, null, 2));

    if (data.success) {
      console.log('\n🎉 API Success!');
      console.log(`   Total players: ${data.data?.total || 0}`);
      console.log(`   Leaderboard entries: ${data.data?.leaderboard?.length || 0}`);

      if (data.data?.leaderboard?.length > 0) {
        console.log('\n👥 Top 3 players:');
        data.data.leaderboard.slice(0, 3).forEach(player => {
          console.log(`   #${player.rank} - ${player.username}: ${player.score} 💎 (${player.win_rate}% win)`);
        });
      } else {
        console.log('\n⚠️ WARNING: Leaderboard is empty!');
        console.log('   This is the problem - API returns success but empty array');
      }
    } else {
      console.error('\n❌ API Error:', data.error || 'Unknown error');
    }

  } catch (error) {
    console.error('\n💥 Fetch error:', error.message);
    console.error('   Stack:', error.stack);
  }

  console.log('\n' + '='.repeat(60));
}

// Run test
testGlobalLeaderboard();
