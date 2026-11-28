import { Document, Font, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { MonthlyReport } from "@/lib/services/reports";
import { monthLabel } from "@/lib/domain/csv";
import { CATEGORIES, CATEGORY_LABELS, DESTINATION_TYPE_LABELS } from "@/lib/domain/types";
import { formatDayShort, TZ } from "@/lib/domain/time";
import { CASH_SHORT, formatEuros } from "@/lib/domain/pricing";

// Pas de césure automatique des mots
Font.registerHyphenationCallback((word) => [word]);

const brand = "#1E1A16";
const s = StyleSheet.create({
  page: { padding: 36, fontSize: 10, fontFamily: "Helvetica", color: "#1c1917" },
  header: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 2, borderBottomColor: brand, paddingBottom: 8, marginBottom: 14 },
  brand: { fontSize: 18, fontFamily: "Helvetica-Bold", color: brand },
  h1: { fontSize: 15, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  h2: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 6, color: brand },
  muted: { color: "#57534e" },
  kpis: { flexDirection: "row", gap: 8, marginTop: 8 },
  kpi: { flex: 1, borderWidth: 1, borderColor: "#d6d3d1", borderRadius: 4, padding: 8 },
  kpiValue: { fontSize: 16, fontFamily: "Helvetica-Bold" },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#e7e5e4", paddingVertical: 3 },
  th: { fontFamily: "Helvetica-Bold", backgroundColor: "#f5f5f4" },
  footer: { position: "absolute", bottom: 24, left: 36, right: 36, fontSize: 8, color: "#57534e", borderTopWidth: 0.5, borderTopColor: "#d6d3d1", paddingTop: 6 },
  disclaimer: { marginTop: 16, padding: 8, borderWidth: 1, borderColor: brand, borderRadius: 4, fontSize: 9 },
});

const kg = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg`;

export function MonthlyReportPdf({ r, generatedAt }: { r: MonthlyReport; generatedAt: Date }) {
  const cols = [48, 52, 135, 168, 50, 70];
  return (
    <Document title={`Récapitulatif ${monthLabel(r.month)} — ${r.bakery.name}`} author="Loopain" language="fr">
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <View>
            <Text style={s.brand}>loopain</Text>
            <Text style={s.muted}>Collecte mutualisée des invendus de boulangerie</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text>Édité le {new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, dateStyle: "long" }).format(generatedAt)}</Text>
          </View>
        </View>

        <Text style={s.h1}>Récapitulatif mensuel — {monthLabel(r.month)}</Text>
        <Text style={{ fontFamily: "Helvetica-Bold" }}>{r.bakery.name}</Text>
        <Text>{r.bakery.address}, {r.bakery.postalCode} {r.bakery.city}</Text>

        <View style={s.kpis}>
          <View style={s.kpi}><Text style={s.muted}>Invendus collectés</Text><Text style={s.kpiValue}>{kg(r.totalKg)}</Text></View>
          <View style={s.kpi}><Text style={s.muted}>Passages avec collecte</Text><Text style={s.kpiValue}>{r.collectedCount}</Text></View>
          <View style={s.kpi}><Text style={s.muted}>CO2e évité (estimation)</Text><Text style={s.kpiValue}>{r.co2Kg.toLocaleString("fr-FR")} kg</Text></View>
          <View style={s.kpi}><Text style={s.muted}>Ventes déclarées</Text><Text style={s.kpiValue}>{formatEuros(r.salesCents).replace(/\u202f|\u00a0/g, " ")}</Text></View>
        </View>

        <Text style={s.h2}>Par catégorie</Text>
        {CATEGORIES.filter((c) => r.byCategory[c] > 0).map((c) => (
          <View key={c} style={s.row}><Text style={{ width: 200 }}>{CATEGORY_LABELS[c]}</Text><Text>{kg(r.byCategory[c])}</Text></View>
        ))}

        <Text style={s.h2}>Destinations</Text>
        {r.byDestination.length === 0 && <Text style={s.muted}>Aucune collecte ce mois-ci.</Text>}
        {r.byDestination.map((d) => (
          <View key={d.name} style={s.row}>
            <Text style={{ width: 260 }}>{d.name}</Text>
            <Text style={{ width: 140 }}>{d.type ? DESTINATION_TYPE_LABELS[d.type] : "—"}</Text>
            <Text>{kg(d.kg)}</Text>
          </View>
        ))}

        <Text style={s.h2}>Détail des passages</Text>
        <View style={[s.row, s.th]} fixed>
          {["Date", "Poids", "Catégories", "Destination(s)", "Temp.", "Contrôle"].map((h, i) => (
            <Text key={h} style={{ width: cols[i] }}>{h}</Text>
          ))}
        </View>
        {r.passages.map((p, i) => (
          <View key={i} style={s.row} wrap={false}>
            <Text style={{ width: cols[0] }}>{formatDayShort(p.day)}</Text>
            <Text style={{ width: cols[1] }}>{p.status === "COLLECTE" ? kg(p.kg) : "rien"}</Text>
            <Text style={{ width: cols[2] }}>{p.categories.map((c) => CATEGORY_LABELS[c]).join(", ") || "—"}</Text>
            <Text style={{ width: cols[3] }}>{p.destinations.join(", ") || "—"}</Text>
            <Text style={{ width: cols[4] }}>{p.temperatureC !== null ? `${p.temperatureC.toLocaleString("fr-FR")} °C` : "—"}</Text>
            <Text style={{ width: cols[5] }}>{p.visualCheckOk === null ? "—" : p.visualCheckOk ? "conforme" : "non conforme"}</Text>
          </View>
        ))}

        <View style={s.disclaimer} wrap={false}>
          <Text style={{ fontFamily: "Helvetica-Bold" }}>Document informatif, non fiscal.</Text>
          {r.salesCents > 0 && <Text>Ventes : {CASH_SHORT.toLowerCase()}, remis en main propre lors de l&apos;enlèvement.</Text>}
          <Text>
            Ce récapitulatif atteste des enlèvements d&apos;invendus réalisés par Loopain auprès de l&apos;établissement, à titre de justificatif
            anti-gaspillage. Il ne constitue pas un reçu fiscal. Les poids sont ceux pesés lors de l&apos;enlèvement. Le CO2e évité est une
            estimation ({r.co2Factor.toLocaleString("fr-FR")} kg CO2e par kg détourné du gaspillage).
          </Text>
        </View>

        <Text style={s.footer} render={({ pageNumber, totalPages }) => `Loopain — ${r.bakery.name} — ${monthLabel(r.month)} — page ${pageNumber}/${totalPages}`} fixed />
      </Page>
    </Document>
  );
}
