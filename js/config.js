// Live sync settings. The publishable key is meant to be public; the app only
// uses Realtime broadcast channels and never reads or writes database tables.
window.PARTY_CONFIG = {
  appName: "Couch Party",
  supabaseUrl: "https://vbvnxfsmdmomejcwevju.supabase.co",
  supabaseKey: "sb_publishable_-r-UTxk0dwsQjp7clga_SA_M1KafNCK",
  // Games kept in the codebase but left out of the lobby. Delete an id to bring that game back.
  // Add ?all=1 to the address to see every game, shelved ones included.
  shelved: ["the-boardroom", "the-colony", "sabotage-night", "the-town", "dial-it-in"]
};
