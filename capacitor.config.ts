/**
 * The APK is a native shell around the deployed web app, so the web app and the
 * APK always run the same code against the same Supabase project.
 * Set CAP_SERVER_URL to your deployed https URL before `npx cap sync android`.
 */
const serverUrl = process.env.CAP_SERVER_URL;

const config = {
  appId: 'Freshikart.com',
  appName: 'Freshikart',
  webDir: 'capacitor-www',
  backgroundColor: '#FFFFFF',
  server: serverUrl
    ? { url: serverUrl, cleartext: false, androidScheme: 'https' }
    : { androidScheme: 'https' },
  android: { allowMixedContent: false },
  plugins: {
    FirebaseAuthentication: {
      authDomain: 'krishan-de9b6.firebaseapp.com',
      providers: ['phone'],
    },
  },
};

export default config;
