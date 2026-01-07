import { readFileSync } from 'fs';

const envContent = readFileSync('.env', 'utf-8');
const apiKeyMatch = envContent.match(/ODDS_API_KEY=(.+)/);
const apiKey = apiKeyMatch ? apiKeyMatch[1].trim() : null;

console.log('🔑 API Key exists:', !!apiKey);
console.log('🔑 API Key length:', apiKey?.length);

async function testChallengeAPI() {
  try {
    console.log('\n📡 Testing Ligue 1 API...\n');

    const url = `https://api.the-odds-api.com/v4/sports/soccer_france_ligue_one/odds/?regions=eu&markets=h2h&apiKey=${apiKey}`;

    const response = await fetch(url);
    console.log('Status:', response.status);

    const data = await response.json();
    console.log('Response type:', Array.isArray(data) ? 'array' : typeof data);
    console.log('Total matches:', Array.isArray(data) ? data.length : 'N/A');

    if (Array.isArray(data) && data.length > 0) {
      console.log('\n📅 First 5 matches:\n');
      data.slice(0, 5).forEach((match, i) => {
        console.log(`${i + 1}. ${match.home_team} vs ${match.away_team}`);
        console.log(`   Date: ${match.commence_time}`);
        console.log(`   Bookmakers: ${match.bookmakers?.length || 0}`);
      });

      const startDate = new Date();
      startDate.setHours(0, 0, 0, 0);

      const endDate = new Date();
      endDate.setDate(endDate.getDate() + 14);
      endDate.setHours(23, 59, 59, 999);

      console.log('\n🗓️  Date Range Filter:');
      console.log('Start:', startDate.toISOString());
      console.log('End:', endDate.toISOString());

      const filtered = data.filter(match => {
        const matchDate = new Date(match.commence_time);
        return matchDate >= startDate && matchDate <= endDate;
      });

      console.log('\n✅ Matches in range:', filtered.length);

      if (filtered.length > 0) {
        console.log('\n📋 Filtered matches:\n');
        filtered.forEach((match, i) => {
          console.log(`${i + 1}. ${match.home_team} vs ${match.away_team} - ${match.commence_time}`);
        });
      }
    } else {
      console.log('⚠️  No matches or error:', data);
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

testChallengeAPI();
