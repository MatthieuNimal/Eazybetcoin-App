#!/usr/bin/env node

/**
 * Test script to call Supabase RPC directly like the API does
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load .env file manually
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const envPath = join(__dirname, '..', '.env');

let supabaseUrl, supabaseAnonKey;
try {
  const envContent = readFileSync(envPath, 'utf-8');
  const lines = envContent.split('\n');
  for (const line of lines) {
    const [key, ...valueParts] = line.split('=');
    const value = valueParts.join('=').trim();
    if (key.trim() === 'NEXT_PUBLIC_SUPABASE_URL') {
      supabaseUrl = value;
    } else if (key.trim() === 'NEXT_PUBLIC_SUPABASE_ANON_KEY') {
      supabaseAnonKey = value;
    }
  }
} catch (error) {
  console.error('Error reading .env file:', error.message);
}

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('❌ Missing Supabase environment variables');
  console.error('   NEXT_PUBLIC_SUPABASE_URL:', supabaseUrl ? 'SET' : 'MISSING');
  console.error('   NEXT_PUBLIC_SUPABASE_ANON_KEY:', supabaseAnonKey ? 'SET' : 'MISSING');
  process.exit(1);
}

console.log('='.repeat(60));
console.log('TESTING SUPABASE RPC: get_leaderboard');
console.log('='.repeat(60));

console.log('\n✅ Supabase URL:', supabaseUrl);
console.log('✅ Supabase Anon Key:', supabaseAnonKey.substring(0, 20) + '...');

const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

console.log('\n📡 Calling get_leaderboard(limit: 10, offset: 0)...');

try {
  const result = await supabase.rpc('get_leaderboard', {
    limit_input: 10,
    offset_input: 0
  });

  console.log('\n📊 RPC Result:');
  console.log('   Error:', result.error);
  console.log('   Data type:', typeof result.data);
  console.log('   Is array:', Array.isArray(result.data));
  console.log('   Length:', result.data?.length);

  if (result.error) {
    console.error('\n❌ RPC Error:', JSON.stringify(result.error, null, 2));
  }

  if (result.data && Array.isArray(result.data)) {
    console.log(`\n✅ Retrieved ${result.data.length} entries`);

    if (result.data.length > 0) {
      console.log('\n👥 First 3 entries:');
      result.data.slice(0, 3).forEach(entry => {
        console.log(`   #${entry.rank} - ${entry.username}: ${entry.leaderboard_score} 💎 (${entry.win_rate}% win)`);
      });

      console.log('\n📝 Full structure of first entry:');
      console.log(JSON.stringify(result.data[0], null, 2));
    } else {
      console.log('\n⚠️ WARNING: RPC returned empty array!');
    }
  } else {
    console.log('\n⚠️ WARNING: Data is not an array or is null');
  }

  // Test profiles count
  console.log('\n📊 Testing direct profiles query...');
  const { count, error: countError } = await supabase
    .from('profiles')
    .select('*', { count: 'exact', head: true });

  console.log('   Profiles count:', count);
  console.log('   Count error:', countError);

  // Test friends leaderboard
  console.log('\n📡 Testing get_friends_leaderboard...');
  const friendsResult = await supabase.rpc('get_friends_leaderboard', {
    user_id_input: '5b40bb99-a44f-48a6-9ff2-fbce04222b3f', // Mat33
    limit_input: 10,
    offset_input: 0
  });

  console.log('   Friends Error:', friendsResult.error);
  console.log('   Friends Data length:', friendsResult.data?.length);

  if (friendsResult.data && friendsResult.data.length > 0) {
    console.log(`\n✅ Friends leaderboard has ${friendsResult.data.length} entries`);
  } else {
    console.log('\n⚠️ Friends leaderboard is empty');
  }

} catch (error) {
  console.error('\n💥 Exception:', error.message);
  console.error('   Stack:', error.stack);
}

console.log('\n' + '='.repeat(60));
