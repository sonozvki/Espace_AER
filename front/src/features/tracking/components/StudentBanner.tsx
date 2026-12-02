import type { ReactNode } from "react";
import { ActionIcon, Avatar, Box, Group, Stack, Text, Title } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { BASE_URL } from "@/lib/api";
import { MONO } from "./DashCard";

export const avatarUrl = (login: string, full = false) =>
  `${BASE_URL}/api/tracking/students/${encodeURIComponent(login)}/avatar${full ? "?full=1" : ""}`;

/** Grande banderole bleue de la fiche étudiant (photo my.epitech si disponible) */
export function StudentBanner({
  login, name, kicker = "mytrombi_", onBack, children,
}: { login: string; name: string; kicker?: string; onBack: () => void; children?: ReactNode }) {
  return (
    <Box p="xl" style={{ background: "var(--epi-blue)", borderRadius: 8, position: "relative", overflow: "hidden" }}>
      <ActionIcon variant="transparent" color="white" onClick={onBack} mb="md" style={{ opacity: 0.8 }}>
        <IconArrowLeft size={20} />
      </ActionIcon>
      <Group gap="xl" wrap="nowrap" align="center">
        <Avatar
          src={avatarUrl(login, true)}
          name={name}
          color="white"
          size={96}
          radius={4}
          style={{ border: "2px solid rgba(255,255,255,0.35)", flexShrink: 0 }}
        />
        <Stack gap={0} style={{ minWidth: 0 }}>
          <Text size="xs" style={{ fontFamily: MONO, color: "rgba(255,255,255,0.65)", letterSpacing: "0.2em" }}>
            {kicker}
          </Text>
          <Title
            order={1}
            ff="Anton, sans-serif"
            tt="uppercase"
            c="white"
            mt={4}
            style={{ fontSize: "clamp(1.8rem, 4vw, 3rem)", lineHeight: 1 }}
          >
            {name}
          </Title>
          <Text size="sm" mt={6} style={{ fontFamily: MONO, color: "rgba(255,255,255,0.55)" }}>
            {login}
          </Text>
        </Stack>
      </Group>
      {children}
    </Box>
  );
}

/** Pavé statistique sur fond bleu (sous la banderole) */
export function StatChip({ label, value, caption, accent }: { label: string; value: string; caption: string; accent?: boolean }) {
  return (
    <Box p="md" style={{ background: "rgba(0,0,0,0.28)" }}>
      <Text size="xs" tt="uppercase" style={{ fontFamily: MONO, color: accent ? "rgba(255,150,130,0.95)" : "rgba(255,255,255,0.7)", letterSpacing: "0.15em" }}>
        {label}
      </Text>
      <Text fw={700} ff="Anton, sans-serif" c="white" mt={4} style={{ fontSize: "1.8rem", lineHeight: 1.1 }}>
        {value}
      </Text>
      <Text size="xs" mt={4} style={{ fontFamily: MONO, color: "rgba(255,255,255,0.6)" }}>
        {caption}
      </Text>
    </Box>
  );
}
