/* Couch Party settings.
 *
 * supabaseUrl / supabaseKey: the live-sync service that carries messages between the TV and the phones.
 * The key is a "publishable" key: it is meant to be public and only lets the game join message channels.
 * If you move to a different Supabase project, change both values here AND the two addresses in the
 * Content-Security-Policy line near the top of index.html, or the browser will block the connection.
 *
 * shelved: games that stay in the code but are hidden from the lobby. Add ?all=1 to the address to see them.
 */
window.PARTY_CONFIG = {
  appName: "Couch Party",
  supabaseUrl: "https://vbvnxfsmdmomejcwevju.supabase.co",
  supabaseKey: "sb_publishable_-r-UTxk0dwsQjp7clga_SA_M1KafNCK",
  shelved: ["the-boardroom", "the-colony", "sabotage-night", "the-town", "dial-it-in"]
};
