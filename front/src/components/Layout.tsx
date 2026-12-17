import { AppShell, Burger, Group, NavLink, Text, ActionIcon, Tooltip, useMantineColorScheme } from "@mantine/core";
import { useDisclosure, useLocalStorage } from "@mantine/hooks";
import { IconSun, IconMoon, IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand } from "@tabler/icons-react";
import { Outlet, useNavigate, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { BASE_URL } from "@/lib/api";

const BASE_NAV_ITEMS = [
  { path: "/dashboard", label: "Tableau de bord" },
  { path: "/memos", label: "Mémos" },
  { path: "/guards", label: "Gardes" },
  { path: "/toolbox", label: "Toolbox" },
  { path: "/suivi", label: "Trombi" },
  { path: "/mytrombi", label: "myTrombi" },
  { path: "/moulis", label: "Moulis" },
  { path: "/annee", label: "Année & équipe" },
  { path: "/whitelist", label: "Whitelist" },
  { path: "/settings", label: "Mon compte" },
];

function NavItems({ onNavigate, onLogout }: { onNavigate: (path: string) => void; onLogout: () => void }) {
  const location = useLocation();
  return (
    <>
      {BASE_NAV_ITEMS.map((item) => (
        <NavLink
          key={item.path}
          label={item.label}
          active={location.pathname.startsWith(item.path)}
          onClick={() => onNavigate(item.path)}
          mb={4}
        />
      ))}
      <NavLink label="Se déconnecter" mt="auto" c="red" onClick={onLogout} />
    </>
  );
}

export function Layout() {
  const [opened, { toggle, close }] = useDisclosure();
  // Ordinateur : barre latérale affichée ou repliée (mémorisé)
  const [docked, setDocked] = useLocalStorage({ key: "layout.sidebar-docked", defaultValue: true });
  const navigate = useNavigate();
  const { user, isLoading, isAuthenticated } = useAuth();
  const { colorScheme, toggleColorScheme } = useMantineColorScheme();

  if (isLoading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  async function handleLogout() {
    await fetch(`${BASE_URL}/auth/logout`, { method: "POST", credentials: "include" });
    navigate("/login");
  }

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{ width: 220, breakpoint: "sm", collapsed: { mobile: !opened, desktop: !docked } }}
      padding="md"
    >
      <AppShell.Header
        bg={colorScheme === "light" ? "var(--epi-blue)" : "var(--epi-panel)"}
        style={{ borderBottom: colorScheme === "light" ? "none" : "1px solid var(--epi-border)" }}
      >
        <Group h="100%" px="md" justify="space-between">
          <Group>
            <Burger
              opened={opened}
              onClick={toggle}
              hiddenFrom="sm"
              size="sm"
              color={colorScheme === "light" ? "white" : undefined}
            />
            <Tooltip label={docked ? "Replier le menu" : "Afficher le menu"} withArrow>
              <ActionIcon
                visibleFrom="sm"
                variant="subtle"
                color={colorScheme === "light" ? "white" : "gray"}
                onClick={() => setDocked(!docked)}
                aria-label={docked ? "Replier le menu" : "Afficher le menu"}
              >
                {docked ? <IconLayoutSidebarLeftCollapse size={20} /> : <IconLayoutSidebarLeftExpand size={20} />}
              </ActionIcon>
            </Tooltip>
            <Text ff="Anton, sans-serif" size="xl" c={colorScheme === "light" ? "white" : "epitech.4"}>
              Espace AER
            </Text>
          </Group>
          <Group gap="sm">
            <ActionIcon
              variant="subtle"
              color={colorScheme === "light" ? "white" : "gray"}
              onClick={toggleColorScheme}
              aria-label="Basculer entre mode clair et sombre"
            >
              {colorScheme === "dark" ? <IconSun size={18} /> : <IconMoon size={18} />}
            </ActionIcon>
            <Text size="sm" c={colorScheme === "light" ? "white" : "dimmed"}>
              {user?.name}
            </Text>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs" bg="var(--epi-panel)" style={{ borderRight: "1px solid var(--epi-border)" }}>
        <NavItems onNavigate={(path) => { navigate(path); close(); }} onLogout={handleLogout} />
      </AppShell.Navbar>

      <AppShell.Main bg="var(--epi-bg)" className="epi-dotted">
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
