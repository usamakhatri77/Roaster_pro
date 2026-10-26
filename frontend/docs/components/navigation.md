# Sidebar

`Sidebar.tsx` — the design's app navigation: brand lockup, pill links, footer action.

```tsx
<Sidebar
  subtitle="Outlet Manager"
  items={[{ to: "/dashboard", label: "Dashboard", icon: "dashboard" }, { to: "/roster", label: "Roster builder", icon: "calendar_month", badge: 2 }]}
  footer={{ label: "Log out", icon: "logout", onClick: signOut }}
  onNavigate={closeDrawer}
/>
```

- Links are `NavLink`s: the active one gets the filled brand pill and a filled icon.
- `badge` shows a small count bubble.
- Width is the `--spacing-sidebar` token (`w-sidebar`, 286 px).

You rarely use it directly: `features/workforce/components/AppShell.tsx` renders it (sticky on
`lg+`, slide-in drawer below) from the `STAFF_NAV` list in `features/workforce/nav.ts`. To add a
screen to the menu, add an entry there.
