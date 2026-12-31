# Getting onto the App Store

## Before the first upload
1. **Name.** TendTogether. Check it in App Store Connect and with a trademark search before the first upload.
2. **App ID** is `com.tendtogether.app`. It can never change after the first upload. Use the same value for `IOS_BUNDLE_ID`.
3. **Domain.** If the site moves to its own domain, change it in `capacitor.config.json`, `www/*.html` and `App.entitlements`.
4. Join the Apple Developer Program. In Identifiers, register the App ID with Push Notifications and Associated Domains.
5. In Keys, create an Apple Push Notifications key. In Railway set `APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `APNS_KEY_ID`, `APNS_KEY`, `OPERATOR_NAME` and `SUPPORT_EMAIL`.
6. Have a lawyer read `/privacy` and `/terms`. The app stores health information.

## Build
Run the "iPhone app" workflow on GitHub: `check` compiles, `upload` sends a build to TestFlight. Upload needs the secrets `APP_STORE_CONNECT_KEY`,
`APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID` and `APPLE_TEAM_ID`. On a Mac: `npm install && npm run sync && npm run open` (Node 24).

## Test on a real iPhone with TestFlight
Alerts arrive and open the right circle. An invite link opens the app. "Send invite" opens the share sheet. Airplane mode shows the offline page. Deleting an account works.

## Listing
- **Subtitle:** Share a parent's care as a family
- **Category:** Lifestyle, or Medical (which gets a closer review)
- **Keywords:** caregiver,elderly,parent,family,aging,medication,tasks,chores,senior,siblings
- **Screenshots:** `screenshots/`, already the size Apple asks for (6.9-inch iPhone, 1320 x 2868). The family in them is made up.
- **Links:** privacy `/privacy`, support `/support`
- **Description:** Caring for a parent shouldn't fall on one person. Put every ride, errand and medicine on one list your whole family shares. Anyone can claim a task, and
  everyone sees what still needs someone. If nobody has claimed a task by 6 PM the evening before, everyone gets an alert. Mark a medicine as given and the whole family knows,
  so it isn't given twice. This app is a shared list, not medical advice. Ask a doctor or pharmacist about medicines.
- **Privacy answers** (all linked to the person, none used for tracking): name, email, health, other user content, user ID, device ID, product interaction.
- **Content rights and age:** say yes to user-generated content. Reporting, blocking, a word filter and contact details are built in.

## Notes for Apple's reviewer
> Families use this to divide care of an aging parent. Demo login: (create an account with a circle, tasks, medicines and a second member, and put it here).
> Native features: alerts through Apple, invite and password links that open the app, the share sheet, and haptics. Report or block people under Family; report notes under Notes.
> Delete an account at the bottom of Family. The app is free and sells nothing.

## Known risks
- **Rule 4.2:** the screens load from our website. Apple rejects apps it sees as repackaged websites. If that happens, the usual fix is more native features, such as a home screen widget.
- **Rule 3.1.1:** don't switch on Stripe while the app sells nothing in-app. Prices are hidden in the app, but a paused circle needs Apple's in-app purchase first.
