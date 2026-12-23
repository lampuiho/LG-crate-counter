# Privacy policy

**Draw log** · <https://lampuiho.github.io/LG-crate-counter/>

Last updated: 23 December 2026

Draw log is a free web page for logging crate draws. One person made it: the GitHub user
[lampuiho](https://github.com/lampuiho), called "I" below. The page has no server. Everything it does
happens in your browser. I never receive what you log or anything from your Google account.

## What the page keeps in your browser

The page saves these in your browser's storage, on your device only:

- your draw log and its settings: where tracking starts, where the cycle starts and when you last edited it;
- whether the "don't work out the w's" box is ticked;
- the numbers you enter in the strategy guide;
- while Google Drive is connected, the sign-in details listed in the next section.

They stay until you clear this site's data in your browser.

## Google Drive, if you connect it

Connecting Google Drive is optional. When you click **Connect and save progress on Google Drive**,
Google asks whether to let the page use only the Drive files it creates itself. This is Google's
`drive.file` permission. The page can't see, open or change any other file in your Drive.

With that permission the page:

- creates one file, `Draw log.json`, in your My Drive. It holds your draw log and its settings. The page
  reads and updates the file to keep your devices in step;
- reads your Google account's email address. It uses it to tell when you sign in with a different
  account, whose Drive has its own log file.

While Drive is connected, the page also keeps these in your browser: Google's access token (which stops
working after about an hour, so the page gets a new one from Google while you use Drive), your email
address, the ID of the `Draw log.json` file, the time of the last version both sides agreed on, and when
Drive was last used, so that it disconnects after 30 minutes with no changes to sync. **Disconnect**
removes them from that browser.

All of this goes directly between your browser and Google. It doesn't pass through any server of mine,
and I can't see it.

## What the page doesn't do

- It has no accounts, analytics or ads, and doesn't track you. It sets no cookies of its own.
- Data from your Google account is used only to save and sync your draw log. It isn't sold, shared,
  used for advertising, or used to train AI models.

Draw log's use and transfer of information received from Google APIs adheres to the
[Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy),
including the Limited Use requirements.

## Other services the page uses

When you open the page, your browser contacts the services below. Like any website, each of them
receives your IP address and basic browser details, and handles them under its own privacy policy.

- **GitHub Pages** hosts the page. See the
  [GitHub General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).
- **Google Fonts** provides the page's fonts. See the [Google Privacy Policy](https://policies.google.com/privacy).
- **jsDelivr** provides Vue, the code library the page is built with. See the
  [jsDelivr privacy policy](https://www.jsdelivr.com/terms/privacy-policy-jsdelivr-net).
- **Google sign-in**: the page loads Google's sign-in code when it opens, so that the Connect button
  works straight away. If you connect, you sign in on Google's own pages, under the
  [Google Privacy Policy](https://policies.google.com/privacy).

## Removing your data

- **Disconnect**, on each device, makes that browser forget the sign-in.
- To take away the page's access to your Drive on every device, remove the app at
  [Google account permissions](https://myaccount.google.com/permissions).
- To delete your log, delete `Draw log.json` from your Google Drive and clear this site's data in your
  browser. A device that is still connected and still has the log will create the file again the next
  time it syncs. Disconnect those devices first, or clear their data too.

## Children

The page isn't aimed at children. Connecting Google Drive needs a Google account, and Google's own age
rules apply.

## Changes

If this policy changes, the new version will be posted here with a new date. Earlier versions are in the
[page's history on GitHub](https://github.com/lampuiho/LG-crate-counter/commits/main/PRIVACY.md).

## Contact

For questions about this policy, open an issue at
<https://github.com/lampuiho/LG-crate-counter/issues>. Issues are public, so don't post anything private
there.
