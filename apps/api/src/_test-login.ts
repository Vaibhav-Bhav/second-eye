/**
 * One-off: hit POST /auth/login locally and dump the raw JSON response.
 * Run: npx tsx src/_test-login.ts
 */
async function main() {
  const res = await fetch('http://localhost:5000/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'owner@secondeye.dev',
      password: 'SecondEye@Dev2026',
    }),
  });

  console.log('HTTP status:', res.status);
  const body = await res.json();
  console.log('Response body:', JSON.stringify(body, null, 2));

  // If login succeeded, inspect what resolveUser would see
  if (body.success && body.data?.user) {
    const profile = body.data.user;
    console.log('\n--- What resolveUser receives ---');
    console.log('profile.roles:', JSON.stringify(profile.roles));
    console.log('typeof profile.roles:', typeof profile.roles);

    const role = (profile.roles as Record<string, string>)?.role_name ?? profile.role;
    console.log('resolved role:', JSON.stringify(role));
    console.log('role === "Owner":', role === 'Owner');
  }
}

main();
