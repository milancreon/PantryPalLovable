# Roadmap

- [ ] Import existing pantry data: waits on CSV/JSON exports of the original tables (pantry items, exclusions, consent records, saved recipes, recipe deliveries, ingredients added by users).
- [ ] Import existing users and link them to new sign-ins: waits on a user export (original ID, username, email). `profiles.legacy_user_id` is reserved for the mapping; accounts without an email (invited teammates, the shared `pantrydemo` login) need a decision.
- [ ] Sign-up policy: open to anyone for now; switch to invite-only if the owner chooses it.
- [ ] Check account deletion end to end with a throwaway account (not run during the migration because the only test account is shared).
- [ ] Google Analytics: the original loaded it only when a measurement ID was set; not carried over until an ID and consent wording are provided.
- [ ] Cutover: publish, then retire the Vercel deployment and its Neon database.
