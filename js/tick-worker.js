/* Keeps the TV's timers running on time when its browser tab is in the background.
 * The page posts an interval in milliseconds and gets a message back on every tick. */
onmessage = function (e) {
  setInterval(function () { postMessage(0); }, Number(e.data) || 1000);
};
