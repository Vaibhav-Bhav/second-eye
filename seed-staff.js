require('dotenv').config({ path: 'apps/api/.env' });
const { supabaseAdmin } = require('./apps/api/dist/config/supabase.js');

async function createStaff() {
  const staff = [
    { email: 'secondeye.co@gmail.com', password: 'Govinda@2121', fullName: 'SecondEye Owner', role: 'Owner' },
    { email: 'mayurdurkar1010@gmail.com', password: 'Mayur@1234', fullName: 'Mayur Durkar', role: 'Branch Manager' },
    { email: 'ketandurkar7@gmail.com', password: 'Ketan@8983', fullName: 'Ketan Durkar', role: 'Branch Manager' },
    { email: 'payalgaikwad7200@gmail.com', password: 'Payal@3005', fullName: 'Payal Gaikwad', role: 'Branch Manager' },
  ];

  const { data: roles, error: rolesErr } = await supabaseAdmin.from('roles').select('id, role_name');
  if (rolesErr) throw rolesErr;

  const roleMap = Object.fromEntries(roles.map(r => [r.role_name, r.id]));

  for (const s of staff) {
    console.log(`Creating auth user: ${s.email}...`);
    const { data: userRecord, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: s.email,
      password: s.password,
      email_confirm: true,
      user_metadata: { full_name: s.fullName }
    });

    let userId = userRecord?.user?.id;

    if (authErr) {
      console.warn(`Auth creation note for ${s.email}: ${authErr.message}`);
      // If user already exists in auth, retrieve their ID by listing/looking up
      const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
      const existing = listData?.users?.find(u => u.email === s.email);
      if (existing) {
        userId = existing.id;
        console.log(`Found existing auth user ID: ${userId}`);
      } else {
        continue;
      }
    }

    const { error: profileErr } = await supabaseAdmin.from('users').upsert({
      id: userId,
      email: s.email,
      full_name: s.fullName,
      role_id: roleMap[s.role] || '8392c06a-7f67-4346-88df-94ce51b88301',
      branch_id: null,
      phone: '7030654027',
      is_active: true
    });

    if (profileErr) console.error(`Profile upsert error for ${s.email}:`, profileErr.message);
    else console.log(`✓ Successfully configured ${s.email} (${s.role})`);
  }
}

createStaff()
  .then(() => console.log('Staff seed completed.'))
  .catch(err => {
    console.error('Staff seed failed:', err);
    process.exit(1);
  });
