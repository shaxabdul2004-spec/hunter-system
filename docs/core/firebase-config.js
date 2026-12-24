/* Online accounts (Google, email, guest), progress sync, live friends and the world leaderboard.
   Set this to null and the app works fully on the device: guest and email accounts are stored locally.
   These web keys are not secret (they are in every page); the Firestore rules protect the data.
   Online accounts work only on the website (https), not when the page is opened from the disk.
   Step by step: README, "Online accounts". Example:

   window.HS_FIREBASE = {
     apiKey: "AIza...",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     appId: "1:123:web:abc",
     providers: ["google", "apple", "github", "email", "guest"]   // the buttons to show
   };
*/
window.HS_FIREBASE = {
  apiKey: "AIzaSyBh1HqmQhxUvthnTxUOKk7tRgmOlWHbrdw",
  authDomain: "hunter-system-d8f8d.firebaseapp.com",
  projectId: "hunter-system-d8f8d",
  appId: "1:314481242585:web:8919fa3ecfa31d598b69c8",
  providers: ["google", "email", "guest"]
};
