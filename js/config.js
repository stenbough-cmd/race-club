/* Race Club site settings. One place for addresses the site needs.
   service: the league's Apps Script web app (ends in /exec). It is not a secret: it does nothing without
   an admin name and password. NEVER put the results address (the one with the secret on the end) here. */
window.RC_CONFIG = {
  discord: 'https://discord.gg/UxWgwDwc9U',   /* the league's Discord invite, shown in the footer, Help and About */
  email: 'admin@raceclubonline.com',           /* the league admin's address: About page contact and the leave-my-name-out-of-AI-stories link */
  service: 'https://script.google.com/macros/s/AKfycbwv4NjXwIlqtE2o9Q9FHNaVrALMvLnsf0_BRCKbAeKxRvIBg_aUfIV82bcEklvCY52zfA/exec'
};
