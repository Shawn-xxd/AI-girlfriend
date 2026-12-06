# Preview first-time onboarding

The current product has no email/password registration screen. First-time users complete the welcome, age/terms consent, profile and preference screens, then the app creates a real Supabase anonymous session automatically.

In the Preview test app, open **Me → Other → Preview onboarding**. This uses the actual onboarding screen with a fresh Zustand store whose storage is temporary. It does not reset the existing onboarding checkpoint, profile, Supabase session, wallet or chat history, and it cannot award another starter gift. Close the preview at any point with the top-right X; completing the walkthrough returns to the previous page. Opening it again starts fresh. Production hides the menu entry and redirects the preview route to Me.

This replays the UI and validation; it does not create a second account or simulate a payment. To test actual new-account provisioning, use a separate test installation/device with a fresh guest identity rather than deleting the existing anonymous session.
