/** Settings. The Supabase project and access table are the ones your UMW dashboard already uses. */
window.GCF_CONFIG = {
  LOGIN_REQUIRED: false,                    // false = opens directly and shows every district; true = email and password, each account sees only its own areas
  SUPABASE_URL: 'https://clkaxpcfxtkolomfrvyx.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNsa2F4cGNmeHRrb2xvbWZydnl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQzMTU4MzMsImV4cCI6MjA4OTg5MTgzM30.3SyRYu784Q8gwIODOLjTDZqaFMz36TEMpazgRz85NTs',
  PHOTOS: { REPO: 'gcfknucklesiwmi01-netizen/Tanks_Anicuts_Data', BRANCH: 'main',
    RENAMED: { 'Gulweta gahpu ela Amuna': 'Galweta gahpu ela Amuna', 'Wara wewa (ID 819527551)': 'Wara wewa (ID 244)', 'Wara wewa (ID 810564638)': 'Wara wewa (ID 188)',
      'Mahawewa (ID 807660168)': 'Mahawewa (ID 170)', 'Mahawewa (ID 811330449)': 'Mahawewa (ID 196)', 'Mahawewa (ID 815962840)': 'Mahawewa (ID 226)',
      'Siyabala wewa (ID 806115989)': 'Siyabala wewa (ID 168)',
      'Gama wewa (ID 811849571)': 'Gama wewa (ID 204)',
      'Alakolawewa Pahala wewa (ID 834413366)': 'Alakolawewa Pahala wewa (ID 310)',
      'Buruthagala wewa (ID 765431967)': 'Buruthagala wewa (ID 11)',
      'Aluth wewa (ID 830609841)': 'Aluth wewa (ID 271)',
      'Maha wewa (ID 818311975)': 'Maha wewa (ID 238)',
      'Gama wewa (ID 818311045)': 'Gama wewa (ID 237)',
      'Game wewa (ID 804198426)': 'Game wewa (ID 155)',
      'Parewewa (ID 811525837)': 'Parewewa (ID 198)',
      'Gamewewa (ID 811402556)': 'Gamewewa (ID 197)',
      'Pare wewa (ID 809472386)': 'Pare wewa (ID 176)',
      'Ehalagaha wewa (ID 832783978)': 'Ehalagaha wewa (ID 292)',
      'Siyabala wewa (ID 802968037)': 'Siyabala wewa (ID 141)',
      'Maha wewa (ID 830785946)': 'Maha wewa (ID 274)',
      'Game wewa (ID 805968645)': 'Game wewa (ID 166)',
      'Game wewa (ID 833272250)': 'Game wewa (ID 302)',
      'Maha wewa (ID 859883884)': 'Maha wewa (ID 322)',
      'Aluth wewa (ID 818313709)': 'Aluth wewa (ID 239)',
      'Ehalagaha wewa (ID 859926517)': 'Ehalagaha wewa (ID 325)' } },   // public GitHub repository with the photos, see js/photos.js
  ACCESS_TABLE: 'user_dsd_access'          // columns: user_id, district, dsd (dsd = 'ALL' gives the whole district; district = 'ALL' gives everything)
};
