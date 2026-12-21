/* Online accounts (Google, Apple, GitHub, email, guest) and progress sync.
   Leave this as null and the app works fully on the device: guest and email accounts are stored locally.
   To switch on online accounts, create a free Firebase project and paste its web config here.
   Step by step: README, "Online accounts". Example:

   window.HS_FIREBASE = {
     apiKey: "AIza...",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     appId: "1:123:web:abc",
     providers: ["google", "apple", "github", "email", "guest"]   // the buttons to show
   };
*/
window.HS_FIREBASE = null;
