import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

function getWeekDates() {
  const now = new Date();
  const currentDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayOfWeek = currentDate.getDay();
  const daysUntilMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(currentDate);
  monday.setDate(currentDate.getDate() + daysUntilMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  return {
    start: monday.toISOString(),
    end: sunday.toISOString(),
  };
}

async function testSupabaseQuery() {
  console.log('=== Testing Supabase Query ===\n');

  const weekDates = getWeekDates();
  console.log('Week Start:', weekDates.start);
  console.log('Week End:', weekDates.end);
  console.log('');

  console.log('Testing query with challenge_matches(count)...');
  const { data: existingChallenges, error: checkError } = await supabase
    .from('challenges')
    .select('*, challenge_matches(count)')
    .eq('sport', 'football')
    .lte('start_date', weekDates.end)
    .gte('end_date', weekDates.start)
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (checkError) {
    console.error('Error:', checkError);
    return;
  }

  console.log('Found challenges:', existingChallenges?.length || 0);
  console.log('');

  if (existingChallenges && existingChallenges.length > 0) {
    const challenge = existingChallenges[0];
    console.log('Challenge ID:', challenge.id);
    console.log('Challenge Name:', challenge.name);
    console.log('Challenge Matches (from select):', JSON.stringify(challenge.challenge_matches));

    const matchesCount = challenge.challenge_matches?.[0]?.count || 0;
    console.log('Matches Count:', matchesCount);
    console.log('');

    console.log('Testing direct query for challenge_matches...');
    const { data: directMatches, error: directError } = await supabase
      .from('challenge_matches')
      .select('id', { count: 'exact' })
      .eq('challenge_id', challenge.id);

    if (directError) {
      console.error('Error:', directError);
    } else {
      console.log('Direct matches count:', directMatches?.length || 0);
    }
  }
}

testSupabaseQuery().catch(console.error);
