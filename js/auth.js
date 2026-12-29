/** Login. window.GCF_AUTH = { login, logout, current } ; each returns { email, access: [{district, dsd}] } or null. */
(function () {
  if (window.GCF_AUTH) return;   // the preview file brings its own
  const C = window.GCF_CONFIG;
  if (!C.LOGIN_REQUIRED) {   // open to everyone
    window.GCF_AUTH = { current: async () => ({ email: '', access: [{ district: 'ALL', dsd: 'ALL' }] }), logout: async () => {} };
    return;
  }
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
  async function withAccess(user) {
    const { data, error } = await sb.from(C.ACCESS_TABLE).select('district,dsd').eq('user_id', user.id);
    if (error) throw new Error('Could not read the areas of this account: ' + error.message);
    return { email: user.email, access: data || [] };
  }
  window.GCF_AUTH = {
    async login(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(/invalid login/i.test(error.message) ? 'Email or password is not correct.' : 'Login failed: ' + error.message);
      return withAccess(data.user);
    },
    async current() { const { data } = await sb.auth.getSession(); return data.session ? withAccess(data.session.user) : null; },
    async logout() { await sb.auth.signOut({ scope: 'local' }); }
  };
})();
