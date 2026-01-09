import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkChallengeStatus() {
  console.log('=== Checking Challenge Status ===\n');

  const { data: challenges, error } = await supabase
    .from('challenges')
    .select('id, name, status, start_date, end_date, created_at')
    .eq('sport', 'football')
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching challenges:', error);
    return;
  }

  console.log(`Found ${challenges?.length || 0} active football challenges:\n`);

  if (challenges && challenges.length > 0) {
    for (const challenge of challenges) {
      console.log(`Challenge ID: ${challenge.id}`);
      console.log(`Name: ${challenge.name}`);
      console.log(`Status: ${challenge.status}`);
      console.log(`Start: ${challenge.start_date}`);
      console.log(`End: ${challenge.end_date}`);
      console.log(`Created: ${challenge.created_at}`);

      const { data: matches, error: matchError } = await supabase
        .from('challenge_matches')
        .select('id, challenge_id, match_id, order_position')
        .eq('challenge_id', challenge.id);

      if (matchError) {
        console.error(`Error fetching matches for challenge ${challenge.id}:`, matchError);
      } else {
        console.log(`Matches linked: ${matches?.length || 0}`);
      }

      const { data: entries, error: entriesError } = await supabase
        .from('challenge_entries')
        .select('id', { count: 'exact' })
        .eq('challenge_id', challenge.id);

      if (entriesError) {
        console.error(`Error fetching entries for challenge ${challenge.id}:`, entriesError);
      } else {
        console.log(`Participants: ${entries?.length || 0}`);
      }

      console.log('---\n');
    }
  } else {
    console.log('No active challenges found.');
  }

  const now = new Date();
  console.log(`Current time: ${now.toISOString()}`);
}

checkChallengeStatus().catch(console.error);
