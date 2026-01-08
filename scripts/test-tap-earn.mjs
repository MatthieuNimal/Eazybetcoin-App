import fetch from 'node-fetch';

const API_URL = 'http://localhost:5000/api/user/tap-earn';

async function testTapEarn() {
  console.log('Testing Tap-to-Earn API...\n');

  // You need to replace this with a real auth token from your browser
  const AUTH_TOKEN = 'YOUR_AUTH_TOKEN_HERE';

  try {
    // Test GET
    console.log('=== TEST 1: GET tap stats ===');
    const getResponse = await fetch(API_URL, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${AUTH_TOKEN}`,
      },
    });
    console.log('Status:', getResponse.status);
    const getData = await getResponse.json();
    console.log('Response:', JSON.stringify(getData, null, 2));
    console.log();

    // Test POST
    console.log('=== TEST 2: POST earn tokens ===');
    const postResponse = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AUTH_TOKEN}`,
      },
      body: JSON.stringify({ taps: 5 }),
    });
    console.log('Status:', postResponse.status);
    const postData = await postResponse.json();
    console.log('Response:', JSON.stringify(postData, null, 2));
    console.log();

  } catch (error) {
    console.error('Error:', error.message);
  }
}

testTapEarn();
