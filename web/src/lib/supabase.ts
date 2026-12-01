import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// null until .env.local is filled in; the chat then works without saving history
export const supabase = url && key ? createClient(url, key, { auth: { flowType: "pkce" } }) : null;

// Visitors start as anonymous users, so chatting works before signing in.
export async function ensureUser() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user;
  const { data: signedIn, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return signedIn.user;
}

const redirectTo = () => `${location.origin}/`;

// An anonymous visitor's chats move into their Google account by linking, rather than signing in fresh.
// If that Google account already exists (they signed in on another device), Google returns
// identity_already_exists and we sign in to it instead; see finishSignIn.
export async function signInWithGoogle() {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  const options = { redirectTo: redirectTo() };
  const { error } = data.session?.user.is_anonymous
    ? await supabase.auth.linkIdentity({ provider: "google", options })
    : await supabase.auth.signInWithOAuth({ provider: "google", options });
  if (error) throw error;
}

// Runs on page load after Google redirects back. Returns true if we came back from Google.
export async function finishSignIn() {
  if (!supabase) return false;
  const params = new URLSearchParams(`${location.search}&${location.hash.slice(1)}`);
  if (!params.has("code") && !params.has("error_code")) return false;
  await supabase.auth.getSession(); // waits until supabase has read the ?code from the URL
  history.replaceState(null, "", "/#chat");
  if (params.get("error_code") === "identity_already_exists") {
    // shortcut: chats made anonymously on this device before signing in stay with the anonymous user
    await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
  } else if (params.has("error_code")) {
    throw new Error(params.get("error_description") ?? "Google sign-in didn't finish. Try again.");
  }
  return true;
}

export async function signOut() {
  await supabase?.auth.signOut();
}
