import { FieldPayProvider } from "../context/FieldPayContext";

import AppShell from "../components/layout/AppShell";

export default function Home() {
  return (
    <FieldPayProvider>
      <AppShell />
    </FieldPayProvider>
  );
}