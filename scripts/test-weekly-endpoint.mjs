async function testWeeklyEndpoint() {
  try {
    console.log('📡 Testing /api/challenges/weekly endpoint...\n');

    const response = await fetch('http://localhost:5000/api/challenges/weekly');

    console.log('Status:', response.status);
    console.log('Status Text:', response.statusText);
    console.log('Headers:', Object.fromEntries(response.headers));

    const contentType = response.headers.get('content-type');

    if (contentType && contentType.includes('application/json')) {
      const data = await response.json();
      console.log('\n📦 Response Data:\n');
      console.log(JSON.stringify(data, null, 2));

      if (data.challenge) {
        console.log('\n✅ Challenge found:');
        console.log('  Name:', data.challenge.name);
        console.log('  Status:', data.challenge.status);
        console.log('  Matches:', data.challenge.matches_count);
        console.log('  Participants:', data.challenge.participants_count);
      } else {
        console.log('\n⚠️  No challenge in response');
      }
    } else {
      const text = await response.text();
      console.log('\n📝 Response Text:\n');
      console.log(text.substring(0, 500));
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error('Stack:', error.stack);
  }
}

testWeeklyEndpoint();
