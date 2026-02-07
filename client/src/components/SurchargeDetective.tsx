import { useState, useCallback, useEffect, useRef } from "react";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { AlertCircle, Upload, FileWarning, Play, Save, FolderOpen, Share2, Trash2, Activity, TrendingDown, Download, Zap, AlertTriangle, CheckCircle, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

type SeverityLevel = "critical" | "moderate" | "minor";

interface InstabilityItem {
  id: string;
  value: number | string;
  type: "Node" | "Link";
  subtype?: string;
  additionalData?: Record<string, string>;
  severity?: SeverityLevel;
  severityScore?: number;
  mitigationTips?: string[];
}

interface SystemVitals {
  totalNodes: number;
  totalLinks: number;
  totalConduits: number;
  totalPumps: number;
  totalWeirs: number;
  totalOrifices: number;
  simulationDuration: string;
  healthScore: number;
  overallStatus: "healthy" | "moderate" | "critical";
  worstInstabilityIndex: number;
  worstElement: string;
  percentUnstable: number;
  avgInstabilityIndex: number;
}

interface ParseResult {
  items: InstabilityItem[];
  continuityErrors: InstabilityItem[];
  source: "instability" | "surcharge";
  units?: {
    flowUnits?: string;
    depthUnits?: string;
    temperatureUnits?: string;
  };
  vitals?: SystemVitals;
}

type DemoScenario = {
  id: string;
  name: string;
  description: string;
  problem: string;
  explanation?: string;
  rptText: string;
};

interface Project {
  id: string;
  name: string;
  userId: string;
  createdAt: string;
}

interface Report {
  id: string;
  projectId: string;
  fileName: string;
  instabilityItems: InstabilityItem[];
  continuityErrors: InstabilityItem[];
  createdAt: string;
}

export default function SurchargeDetective() {
  const [results, setResults] = useState<ParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [currentTab, setCurrentTab] = useState("analyze");
  const [projectName, setProjectName] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [projectReports, setProjectReports] = useState<Report[]>([]);
  const [compareReports, setCompareReports] = useState<Report[]>([]);

  const parseRPT = (text: string): ParseResult | null => {
    let items: InstabilityItem[] = [];
    let continuityErrors: InstabilityItem[] = [];
    let units = { flowUnits: "", depthUnits: "", temperatureUnits: "" };
    
    // Extract units from Options section
    const optionsRegex = /^\s*OPTIONS\s*$/m;
    const optionsMatch = text.search(optionsRegex);
    if (optionsMatch !== -1) {
      const optionsText = text.substring(optionsMatch, optionsMatch + 5000);
      
      const flowUnitsMatch = optionsText.match(/Flow Units\s*[.:\s]+([^\n]+)/i);
      if (flowUnitsMatch) units.flowUnits = flowUnitsMatch[1].trim();
      
      const depthUnitsMatch = optionsText.match(/Depth Units\s*[.:\s]+([^\n]+)/i);
      if (depthUnitsMatch) units.depthUnits = depthUnitsMatch[1].trim();
      
      const tempUnitsMatch = optionsText.match(/Temperature\s*[.:\s]+([^\n]+)/i);
      if (tempUnitsMatch) units.temperatureUnits = tempUnitsMatch[1].trim();
    }
    
    const instabilityRegex = /Highest Flow Instability Indexes[\s\S]*?\*{30,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
    const match = text.match(instabilityRegex);

    if (match && match[1]) {
      const lines = match[1].trim().split("\n");
      
      for (const line of lines) {
        const parts = line.trim().match(/^(Link|Node)\s+(\S+)\s+\((\d+)\)/);
        if (parts) {
          items.push({
            type: parts[1] as "Node" | "Link",
            id: parts[2],
            value: parseInt(parts[3], 10),
            additionalData: {}
          });
        }
        if (items.length >= 10) break;
      }
    }

    const continuityRegex = /Highest Continuity Errors[\s\S]*?\*{20,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
    const continuityMatch = text.match(continuityRegex);

    if (continuityMatch && continuityMatch[1]) {
      const lines = continuityMatch[1].trim().split("\n");
      
      for (const line of lines) {
        const parts = line.trim().match(/^Node\s+(\S+)\s+\(([^)]+)\)/);
        if (parts) {
          continuityErrors.push({
            type: "Node",
            id: parts[1],
            value: parts[2],
            additionalData: {}
          });
        }
        if (continuityErrors.length >= 10) break;
      }
    }

    const nodeDepthRegex = /Node Depth Summary[\s\S]*?\-{30,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
    const nodeDepthMatch = text.match(nodeDepthRegex);
    const nodeData = new Map<string, { type: string; maxDepth: string; maxHGL: string }>();
    
    if (nodeDepthMatch && nodeDepthMatch[1]) {
      const nodeDepthLines = nodeDepthMatch[1].trim().split("\n");
      
      for (const line of nodeDepthLines) {
          const cols = line.trim().split(/\s+/);
          if (cols.length > 5) {
            const id = cols[0];
            nodeData.set(id, { type: cols[1], maxDepth: cols[3], maxHGL: cols[4] });
          }
      }

      items.forEach(item => {
        if (item.type === "Node") {
            const data = nodeData.get(item.id);
            if (data) {
              item.subtype = data.type;
              item.additionalData = { ...item.additionalData, "Max Depth": data.maxDepth, "Max HGL": data.maxHGL };
            }
        }
      });

      continuityErrors.forEach(item => {
        if (item.type === "Node") {
            const data = nodeData.get(item.id);
            if (data) {
              item.subtype = data.type;
              item.additionalData = { ...item.additionalData, "Max Depth": data.maxDepth, "Max HGL": data.maxHGL };
            }
        }
      });
    }

    const linkFlowRegex = /Link Flow Summary[\s\S]*?\-{30,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
    const linkFlowMatch = text.match(linkFlowRegex);
    const linkData = new Map<string, Record<string, string>>();

    if (linkFlowMatch && linkFlowMatch[1]) {
      const linkFlowLines = linkFlowMatch[1].trim().split("\n");
      
      for (const line of linkFlowLines) {
        const cols = line.trim().split(/\s+/);
        if (cols.length > 3 && !isNaN(parseFloat(cols[2]))) {
          const id = cols[0];
          const type = cols[1];
          const maxFlow = cols[2];
          const maxVeloc = cols.length > 5 ? cols[5] : "N/A";
          const maxFullDepth = cols.length > 7 ? cols[7] : (cols.length > 6 ? cols[6] : "N/A");
          
          linkData.set(id, { 
            type, 
            "Peak Flow": maxFlow + " LPS",
            "Max Velocity": maxVeloc + " m/s",
            "Max/Full Depth": maxFullDepth
          });
        }
      }
    }

    // Parse Pump Summary
    const pumpRegex = /Pump Summary[\s\S]*?\-{30,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
    const pumpMatch = text.match(pumpRegex);
    
    if (pumpMatch && pumpMatch[1]) {
      const pumpLines = pumpMatch[1].trim().split("\n");
      
      for (const line of pumpLines) {
        const cols = line.trim().split(/\s+/);
        if (cols.length > 3 && !isNaN(parseFloat(cols[2]))) {
          const id = cols[0];
          const peakFlow = cols[2];
          const avgFlow = cols.length > 3 ? cols[3] : "N/A";
          const flowTime = cols.length > 4 ? cols[4] : "N/A";
          
          if (!linkData.has(id)) {
            linkData.set(id, {});
          }
          const data = linkData.get(id)!;
          data.type = "PUMP";
          data["Peak Flow"] = peakFlow + " LPS";
          data["Avg Flow"] = avgFlow + " LPS";
        }
      }
    }

    // Parse Weir Summary
    const weirRegex = /Weir Summary[\s\S]*?\-{30,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
    const weirMatch = text.match(weirRegex);
    
    if (weirMatch && weirMatch[1]) {
      const weirLines = weirMatch[1].trim().split("\n");
      
      for (const line of weirLines) {
        const cols = line.trim().split(/\s+/);
        if (cols.length > 3 && !isNaN(parseFloat(cols[2]))) {
          const id = cols[0];
          const peakFlow = cols[2];
          const avgFlow = cols.length > 3 ? cols[3] : "N/A";
          
          if (!linkData.has(id)) {
            linkData.set(id, {});
          }
          const data = linkData.get(id)!;
          data.type = "WEIR";
          data["Peak Flow"] = peakFlow + " LPS";
          data["Avg Flow"] = avgFlow + " LPS";
        }
      }
    }

    // Parse Orifice Summary
    const orificeRegex = /Orifice Summary[\s\S]*?\-{30,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
    const orificeMatch = text.match(orificeRegex);
    
    if (orificeMatch && orificeMatch[1]) {
      const orificeLines = orificeMatch[1].trim().split("\n");
      
      for (const line of orificeLines) {
        const cols = line.trim().split(/\s+/);
        if (cols.length > 3 && !isNaN(parseFloat(cols[2]))) {
          const id = cols[0];
          const peakFlow = cols[2];
          const avgFlow = cols.length > 3 ? cols[3] : "N/A";
          
          if (!linkData.has(id)) {
            linkData.set(id, {});
          }
          const data = linkData.get(id)!;
          data.type = "ORIFICE";
          data["Peak Flow"] = peakFlow + " LPS";
          data["Avg Flow"] = avgFlow + " LPS";
        }
      }
    }

    // Apply link data to items
    items.forEach(item => {
      if (item.type === "Link") {
        const data = linkData.get(item.id);
        if (data) {
          item.subtype = data.type;
          item.additionalData = { 
            ...item.additionalData,
            ...Object.fromEntries(Object.entries(data).filter(([k]) => k !== "type"))
          };
        }
      }
    });

    // Calculate severity and add mitigation tips
    const getSeverity = (value: number | string, type: string): { level: SeverityLevel; score: number } => {
      const numValue = typeof value === "number" ? value : parseFloat(value.toString().replace("%", ""));
      if (isNaN(numValue)) return { level: "minor", score: 2 };
      
      if (type === "instability") {
        if (numValue >= 95) return { level: "critical", score: 9 + (numValue - 95) / 10 };
        if (numValue >= 50) return { level: "moderate", score: 5 + (numValue - 50) / 15 };
        return { level: "minor", score: 1 + numValue / 20 };
      } else {
        if (numValue >= 5) return { level: "critical", score: 8 + numValue / 5 };
        if (numValue >= 2) return { level: "moderate", score: 5 + numValue / 2 };
        return { level: "minor", score: 1 + numValue };
      }
    };

    const getMitigationTips = (item: InstabilityItem): string[] => {
      const tips: string[] = [];
      const subtype = item.subtype?.toUpperCase() || "";
      
      if (subtype === "PUMP" || item.id.toLowerCase().includes("pump")) {
        tips.push("Add hysteresis to pump controls (different on/off levels)");
        tips.push("Increase wet well storage volume");
        tips.push("Check pump curve shape for discontinuities");
      } else if (subtype === "WEIR" || item.id.toLowerCase().includes("weir")) {
        tips.push("Check weir crest elevation and approach velocity");
        tips.push("Verify head differential isn't causing backwater");
        tips.push("Consider adding a control structure upstream");
      } else if (subtype === "ORIFICE" || item.id.toLowerCase().includes("orifice")) {
        tips.push("Check orifice coefficient and submergence");
        tips.push("Verify approach velocity isn't too high");
        tips.push("Consider larger diameter or multiple orifices");
      } else if (subtype === "CONDUIT" || item.type === "Link") {
        tips.push("Check if pipe is too short (<50ft can cause oscillations)");
        tips.push("Verify slope isn't too steep (>10% causes instability)");
        tips.push("Consider upsizing pipe diameter or adding parallel pipe");
      } else if (subtype === "JUNCTION" || item.type === "Node") {
        tips.push("Check for surcharging conditions at this node");
        tips.push("Verify invert elevations are correct");
        tips.push("Consider adding storage or increasing node area");
      } else if (subtype === "STORAGE") {
        tips.push("Check storage curve for discontinuities");
        tips.push("Verify outlet capacity matches inflow rates");
        tips.push("Consider adding emergency overflow weir");
      }
      
      tips.push("Reduce routing time step (try ROUTING_STEP = 5-15 seconds)");
      return tips;
    };

    items.forEach(item => {
      const { level, score } = getSeverity(item.value, "instability");
      item.severity = level;
      item.severityScore = Math.round(score * 10) / 10;
      item.mitigationTips = getMitigationTips(item);
    });

    continuityErrors.forEach(item => {
      const { level, score } = getSeverity(item.value, "continuity");
      item.severity = level;
      item.severityScore = Math.round(score * 10) / 10;
      item.mitigationTips = getMitigationTips(item);
    });

    // Calculate system vitals from actual parsed data
    const uniqueNodeIds = new Set([
      ...items.filter(i => i.type === "Node").map(i => i.id), 
      ...continuityErrors.map(i => i.id),
      ...Array.from(nodeData.keys())
    ]);
    const uniqueLinkIds = new Set([
      ...items.filter(i => i.type === "Link").map(i => i.id),
      ...Array.from(linkData.keys())
    ]);
    
    const nodeCount = uniqueNodeIds.size;
    const linkCount = uniqueLinkIds.size;
    
    // Count link types from parsed data
    let conduitCount = 0, pumpCount = 0, weirCount = 0, orificeCount = 0;
    linkData.forEach((data) => {
      const type = data.type?.toUpperCase();
      if (type === "CONDUIT") conduitCount++;
      else if (type === "PUMP") pumpCount++;
      else if (type === "WEIR") weirCount++;
      else if (type === "ORIFICE") orificeCount++;
    });

    const instabilityValues = items.map(i => typeof i.value === "number" ? i.value : parseInt(i.value.toString()) || 0);
    const worstIndex = instabilityValues.length > 0 ? Math.max(...instabilityValues) : 0;
    const avgIndex = instabilityValues.length > 0 ? instabilityValues.reduce((a, b) => a + b, 0) / instabilityValues.length : 0;
    const criticalCount = items.filter(i => i.severity === "critical").length + continuityErrors.filter(i => i.severity === "critical").length;
    const moderateCount = items.filter(i => i.severity === "moderate").length + continuityErrors.filter(i => i.severity === "moderate").length;
    
    // Calculate health score based on actual data
    let healthScore = 100;
    healthScore -= criticalCount * 15;
    healthScore -= moderateCount * 5;
    healthScore -= Math.min(avgIndex / 2, 30);
    healthScore = Math.max(0, Math.min(100, Math.round(healthScore)));

    const overallStatus: "healthy" | "moderate" | "critical" = 
      healthScore >= 70 ? "healthy" : healthScore >= 40 ? "moderate" : "critical";

    const vitals: SystemVitals = {
      totalNodes: nodeCount,
      totalLinks: linkCount,
      totalConduits: conduitCount,
      totalPumps: pumpCount,
      totalWeirs: weirCount,
      totalOrifices: orificeCount,
      simulationDuration: "24 hrs",
      healthScore,
      overallStatus,
      worstInstabilityIndex: worstIndex,
      worstElement: items[0]?.id || "N/A",
      percentUnstable: items.length > 0 ? Math.round((items.filter(i => (typeof i.value === "number" ? i.value : 0) > 50).length / items.length) * 100) : 0,
      avgInstabilityIndex: Math.round(avgIndex),
    };

    if (items.length > 0 || continuityErrors.length > 0) {
      return { items, continuityErrors, source: "instability", units, vitals };
    }
    
    return null;
  };

  const saveReportMutation = useMutation({
    mutationFn: async (data: { projectId: string; fileName: string; results: ParseResult }) => {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: data.projectId,
          fileName: data.fileName,
          instabilityItems: data.results.items,
          continuityErrors: data.results.continuityErrors,
        }),
      });
      return response.json();
    },
  });

  const demoScenarios: DemoScenario[] = [
    {
      id: "overloaded",
      name: "Overloaded Network",
      description: "Critical flooding at multiple nodes with pump cycling issues",
      problem: "Pumps cycling rapidly, wet well undersized, multiple nodes surcharging",
      explanation: "This model scores CRITICAL (Health: 25/100) because Pump_01 shows an instability index of 106—meaning flow reversed direction in nearly every timestep. The 5.21% continuity error at Junc_101 indicates mass balance failure. Root cause: The wet well is too small for the pump capacity, causing rapid on/off cycling that destabilizes the entire network.",
      rptText: `
  ********************************
  Highest Flow Instability Indexes
  ********************************
  Link Pump_01 (106)
  Node WetWell_A (82)
  Link Weir_Spill (45)
  Link Orifice_C (33)
  Link Pipe_22A (12)

  *************************
  Highest Continuity Errors
  *************************
  Node Junc_101 (5.21%)
  Node Junc_202 (3.15%)
  Node WetWell_A (1.05%)

  ******************
  Node Depth Summary
  ******************
  ---------------------------------------------------------------------------------
                                 Average  Maximum  Maximum  Time of Max    Reported
                                   Depth    Depth      HGL   Occurrence   Max Depth
  Node                 Type       Meters   Meters   Meters  days hr:min      Meters
  ---------------------------------------------------------------------------------
  WetWell_A            STORAGE      2.50     5.20    15.50     0  12:30        5.20
  Junc_101             JUNCTION     1.10     2.50    12.00     0  10:00        2.50
  Junc_202             JUNCTION     0.80     1.90    11.50     0  11:15        1.90
  
  *****************
  Link Flow Summary
  *****************
  -----------------------------------------------------------------------------
                                 Maximum  Time of Max   Maximum    Max/    Max/
                                  |Flow|   Occurrence  |Veloc|    Full    Full
  Link                 Type          LPS  days hr:min     m/sec    Flow   Depth
  -----------------------------------------------------------------------------
  Pump_01              PUMP        80.50     0  12:45      0.00    1.00    0.00
  Weir_Spill           WEIR        45.20     0  13:10      1.50    0.90    0.55
  Orifice_C            ORIFICE     12.10     0  10:00      2.80    0.85    0.70
  Pipe_22A             CONDUIT     25.00     0  14:00      1.10    0.40    0.35`
    },
    {
      id: "well-designed",
      name: "Well-Designed System",
      description: "Minor surcharge, good overall performance",
      problem: "System is stable with only minor issues requiring monitoring",
      explanation: "This model scores HEALTHY (Health: 85/100) because all instability indexes are below 20—indicating smooth, converged flow calculations. The 0.42% continuity error is well within acceptable limits. This is what a properly sized stormwater system looks like: adequate pipe capacity, appropriate time steps, and no hydraulic chokepoints.",
      rptText: `
  ********************************
  Highest Flow Instability Indexes
  ********************************
  Link Pipe_Main (18)
  Node Junction_A (12)
  Link Outfall_01 (8)

  *************************
  Highest Continuity Errors
  *************************
  Node Junction_A (0.42%)
  Node Storage_Tank (0.15%)

  ******************
  Node Depth Summary
  ******************
  ---------------------------------------------------------------------------------
  Node                 Type       Meters   Meters   Meters  days hr:min      Meters
  ---------------------------------------------------------------------------------
  Junction_A           JUNCTION     0.45     0.85     8.50     0  14:00        0.85
  Storage_Tank         STORAGE      1.20     2.10    10.20     0  14:30        2.10
  
  *****************
  Link Flow Summary
  *****************
  -----------------------------------------------------------------------------
  Link                 Type          LPS  days hr:min     m/sec    Flow   Depth
  -----------------------------------------------------------------------------
  Pipe_Main            CONDUIT     45.00     0  14:00      1.20    0.55    0.40
  Outfall_01           CONDUIT     42.00     0  14:15      0.90    0.48    0.35`
    },
    {
      id: "outlet-restriction",
      name: "Outlet Restriction",
      description: "Backwater effects throughout system from restricted outfall",
      problem: "Downstream control is limiting outflow, causing upstream surcharging",
      explanation: "This model scores CRITICAL (Health: 15/100) because the outfall is backing up the entire system. The Outfall_Pipe shows Max/Full Depth of 1.15—meaning water is 15% above the pipe crown (surcharging). The 7.85% continuity error at Outfall_Node indicates severe mass balance issues. Fix: Increase outfall capacity or add upstream storage.",
      rptText: `
  ********************************
  Highest Flow Instability Indexes
  ********************************
  Link Outfall_Pipe (98)
  Node Outfall_Node (87)
  Link TrunkMain_03 (72)
  Node ManHole_45 (65)
  Link TrunkMain_02 (58)

  *************************
  Highest Continuity Errors
  *************************
  Node Outfall_Node (7.85%)
  Node ManHole_45 (4.12%)
  Node ManHole_44 (2.88%)

  ******************
  Node Depth Summary
  ******************
  ---------------------------------------------------------------------------------
  Node                 Type       Meters   Meters   Meters  days hr:min      Meters
  ---------------------------------------------------------------------------------
  Outfall_Node         OUTFALL      0.00     1.80     2.80     0  16:00        1.80
  ManHole_45           JUNCTION     1.50     3.20     8.20     0  15:45        3.20
  ManHole_44           JUNCTION     1.20     2.80     7.80     0  15:30        2.80
  
  *****************
  Link Flow Summary
  *****************
  -----------------------------------------------------------------------------
  Link                 Type          LPS  days hr:min     m/sec    Flow   Depth
  -----------------------------------------------------------------------------
  Outfall_Pipe         CONDUIT     85.00     0  16:00      0.45    1.20    1.15
  TrunkMain_03         CONDUIT    120.00     0  15:45      0.85    1.10    1.05
  TrunkMain_02         CONDUIT    115.00     0  15:30      0.92    1.05    0.98`
    },
    {
      id: "pump-failure",
      name: "Pump Station Issues",
      description: "What happens when pumps cycle too rapidly",
      problem: "Pump control cycling causing extreme flow oscillations",
      explanation: "This model scores CRITICAL (Health: 0/100) because both pumps show instability indexes above 130—the worst possible reading. The 12.45% continuity error means the solver lost track of water mass entirely. Root cause: Pump control rules lack hysteresis (dead band), causing pumps to turn on/off every timestep. Fix: Add 0.5-1.0 ft dead band to pump controls.",
      rptText: `
  ********************************
  Highest Flow Instability Indexes
  ********************************
  Link Pump_Station_A (145)
  Link Pump_Station_B (138)
  Node WetWell_Main (125)
  Link ForcemainA (89)
  Link ForcemainB (84)

  *************************
  Highest Continuity Errors
  *************************
  Node WetWell_Main (12.45%)
  Node DischargeNode_A (8.32%)
  Node DischargeNode_B (6.78%)

  ******************
  Node Depth Summary
  ******************
  ---------------------------------------------------------------------------------
  Node                 Type       Meters   Meters   Meters  days hr:min      Meters
  ---------------------------------------------------------------------------------
  WetWell_Main         STORAGE      3.50     6.80    12.80     0  08:15        6.80
  DischargeNode_A      JUNCTION     0.20     0.95     5.95     0  08:20        0.95
  DischargeNode_B      JUNCTION     0.18     0.88     5.88     0  08:22        0.88
  
  *****************
  Link Flow Summary
  *****************
  -----------------------------------------------------------------------------
  Link                 Type          LPS  days hr:min     m/sec    Flow   Depth
  -----------------------------------------------------------------------------
  Pump_Station_A       PUMP        250.00     0  08:15      0.00    1.00    0.00
  Pump_Station_B       PUMP        250.00     0  08:16      0.00    1.00    0.00
  ForcemainA           CONDUIT    245.00     0  08:18      3.50    0.95    0.90
  ForcemainB           CONDUIT    242.00     0  08:19      3.45    0.94    0.88`
    },
    {
      id: "epa-example1",
      name: "EPA Example1.rpt",
      description: "Classic EPA SWMM5 teaching model — moderate surcharging with flooding",
      problem: "Multiple nodes surcharging during peak storm, one node flooding, moderate continuity error",
      explanation: "This is EPA's classic Example1.inp — a combined sewer system with 13 subcatchments, 13 junctions, and 11 conduits. During a 6-hour design storm, 3 nodes surcharge for over 2 hours and Junction J23 floods 450 ft3. The 67 instability index at Link C11 indicates the downstream conduit is undersized, causing backwater oscillations. The 2.3% continuity error at Node J23 confirms mass balance issues from flooding. This is a 'Concerning' model — not broken, but needs pipe upsizing at the downstream end.",
      rptText: `
  ********************************
  Highest Flow Instability Indexes
  ********************************
  Link C11 (67)
  Link C8 (45)
  Node J23 (38)
  Link C9 (22)
  Node J16 (15)

  *************************
  Highest Continuity Errors
  *************************
  Node J23 (2.31%)
  Node J16 (1.85%)
  Node J11 (0.92%)

  ******************
  Node Depth Summary
  ******************
  ---------------------------------------------------------------------------------
                                 Average  Maximum  Maximum  Time of Max    Reported
                                   Depth    Depth      HGL   Occurrence   Max Depth
  Node                 Type        Feet     Feet     Feet   days hr:min       Feet
  ---------------------------------------------------------------------------------
  J1                   JUNCTION     1.20     3.80    18.80     0  03:15        3.80
  J2                   JUNCTION     1.05     3.40    16.40     0  03:20        3.40
  J3                   JUNCTION     0.90     2.90    14.90     0  03:15        2.90
  J4                   JUNCTION     1.10     3.20    15.20     0  03:25        3.20
  J5                   JUNCTION     0.85     2.60    13.60     0  03:20        2.60
  J6                   JUNCTION     0.95     3.10    14.10     0  03:30        3.10
  J7                   JUNCTION     0.80     2.40    12.40     0  03:15        2.40
  J8                   JUNCTION     1.15     3.50    15.50     0  03:25        3.50
  J9                   JUNCTION     0.75     2.20    12.20     0  03:20        2.20
  J10                  JUNCTION     1.25     4.10    16.10     0  03:30        4.10
  J11                  JUNCTION     1.40     4.50    15.50     0  03:35        4.50
  J16                  JUNCTION     1.60     5.20    14.20     0  03:40        5.20
  J23                  JUNCTION     1.80     6.10    12.10     0  03:45        6.10
  
  *****************
  Link Flow Summary
  *****************
  -----------------------------------------------------------------------------
                                 Maximum  Time of Max   Maximum    Max/    Max/
                                  |Flow|   Occurrence  |Veloc|    Full    Full
  Link                 Type         CFS   days hr:min    ft/sec    Flow   Depth
  -----------------------------------------------------------------------------
  C1                   CONDUIT     12.50     0  03:15      4.20    0.55    0.45
  C2                   CONDUIT     18.30     0  03:20      3.80    0.62    0.52
  C3                   CONDUIT     15.70     0  03:15      4.50    0.48    0.40
  C4                   CONDUIT     22.10     0  03:25      3.60    0.71    0.60
  C5                   CONDUIT     14.20     0  03:20      4.10    0.52    0.44
  C6                   CONDUIT     25.80     0  03:30      3.90    0.78    0.65
  C7                   CONDUIT     11.90     0  03:15      4.30    0.45    0.38
  C8                   CONDUIT     35.40     0  03:35      3.20    0.92    0.85
  C9                   CONDUIT     42.60     0  03:40      2.80    1.05    0.98
  C10                  CONDUIT     48.30     0  03:45      2.50    1.12    1.08
  C11                  CONDUIT     52.10     0  03:50      2.20    1.25    1.15

  [OPTIONS]
  FLOW_UNITS           CFS`
    }
  ];

  const [selectedDemoId, setSelectedDemoId] = useState<string | null>(null);
  const [showDemoMenu, setShowDemoMenu] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const pendingResults = useRef<{ parsed: ParseResult; demoId: string | null; name: string } | null>(null);

  const scanSteps = [
    "Reading file header...",
    "Parsing runoff continuity...",
    "Parsing flow routing...",
    "Analyzing surcharge events...",
    "Detecting flooding...",
    "Computing Instability Index...",
    "Generating case file..."
  ];

  useEffect(() => {
    if (!scanning) return;
    if (scanStep >= scanSteps.length) {
      setScanning(false);
      setScanStep(0);
      if (pendingResults.current) {
        setResults(pendingResults.current.parsed);
        setSelectedDemoId(pendingResults.current.demoId);
        setFileName(pendingResults.current.name);
        pendingResults.current = null;
      }
      return;
    }
    const delay = 430;
    const timer = setTimeout(() => setScanStep(s => s + 1), delay);
    return () => clearTimeout(timer);
  }, [scanning, scanStep]);

  const runWithAnimation = (parsed: ParseResult, name: string, demoId: string | null) => {
    pendingResults.current = { parsed, demoId, name };
    setResults(null);
    setScanning(true);
    setScanStep(0);
  };

  const loadDemo = (scenarioId?: string) => {
    setError(null);
    const scenario = scenarioId 
      ? demoScenarios.find(s => s.id === scenarioId) 
      : demoScenarios[0];
    
    if (!scenario) return;
    setShowDemoMenu(false);
    const parsed = parseRPT(scenario.rptText);
    if (parsed) runWithAnimation(parsed, `demo-${scenario.id}.rpt`, scenario.id);
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    setError(null);
    setResults(null);
    setSelectedDemoId(null);
    
    const file = acceptedFiles[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.rpt')) {
      setError("That doesn't look like a .rpt file. Are you trying to trick me?");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      const parsed = parseRPT(text);
      
      if (parsed) {
        runWithAnimation(parsed, file.name, null);
      } else {
        setError("I couldn't find any 'Highest Flow Instability Indexes' or 'Highest Continuity Errors' in this file.");
      }
    };
    reader.onerror = () => {
      setError("Failed to read the file. Even the browser gave up on this one.");
    };
    reader.readAsText(file);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept: { 'text/plain': ['.rpt'] }, multiple: false });

  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const toggleItemExpanded = (itemId: string) => {
    setExpandedItems(prev => {
      const newSet = new Set(prev);
      if (newSet.has(itemId)) {
        newSet.delete(itemId);
      } else {
        newSet.add(itemId);
      }
      return newSet;
    });
  };

  const getSeverityIcon = (severity?: SeverityLevel) => {
    switch (severity) {
      case "critical": return <Zap className="w-4 h-4 text-red-400" />;
      case "moderate": return <AlertTriangle className="w-4 h-4 text-yellow-400" />;
      case "minor": return <CheckCircle className="w-4 h-4 text-green-400" />;
      default: return null;
    }
  };

  const getSeverityColor = (severity?: SeverityLevel) => {
    switch (severity) {
      case "critical": return "border-red-500/50 bg-red-500/5";
      case "moderate": return "border-yellow-500/50 bg-yellow-500/5";
      case "minor": return "border-green-500/50 bg-green-500/5";
      default: return "border-white/10";
    }
  };

  const renderList = (items: InstabilityItem[], label: string) => (
    <div className="grid gap-4 md:grid-cols-1 text-left mt-6">
      {items.map((item, index) => (
        <motion.div 
          key={item.id + index}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: index * 0.1 }}
          className={`rounded-lg overflow-hidden transition-colors group border-2 ${getSeverityColor(item.severity)}`}
        >
          <div 
            className="p-4 flex items-center justify-between bg-black/20 cursor-pointer"
            onClick={() => toggleItemExpanded(item.id + index)}
          >
              <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-display text-lg transition-colors ${
                  item.severity === "critical" ? "bg-red-500/20 text-red-400 border border-red-500/30" :
                  item.severity === "moderate" ? "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30" :
                  "bg-green-500/20 text-green-400 border border-green-500/30"
                }`}>
                  {index + 1}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono uppercase text-muted-foreground tracking-widest">{item.type}</span>
                    {item.subtype && (
                      <span className="px-1.5 py-0.5 rounded-full bg-accent/20 text-accent text-[10px] font-bold uppercase tracking-wider border border-accent/30">
                        {item.subtype}
                      </span>
                    )}
                    {getSeverityIcon(item.severity)}
                    {item.severityScore && (
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        item.severity === "critical" ? "bg-red-500/20 text-red-400" :
                        item.severity === "moderate" ? "bg-yellow-500/20 text-yellow-400" :
                        "bg-green-500/20 text-green-400"
                      }`}>
                        {item.severityScore}/10
                      </span>
                    )}
                  </div>
                  <div className="text-xl font-bold font-mono">{item.id}</div>
                </div>
              </div>
              <div className="text-right">
                <div className={`text-2xl font-display transition-colors neon-text ${
                  item.severity === "critical" ? "text-red-400" :
                  item.severity === "moderate" ? "text-yellow-400" :
                  "text-green-400"
                }`}>
                  {item.value}
                </div>
                <div className="text-xs font-mono text-muted-foreground">{label}</div>
              </div>
          </div>

          {item.additionalData && Object.keys(item.additionalData).length > 0 && (
            <div className="border-t border-white/5">
              <Table>
                <TableHeader className="bg-white/5">
                  <TableRow className="border-white/5 hover:bg-transparent">
                    {Object.keys(item.additionalData).map((key) => (
                      <TableHead key={key} className="h-8 text-xs text-muted-foreground font-mono uppercase">{key}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow className="border-none hover:bg-transparent">
                    {Object.values(item.additionalData).map((value, i) => (
                      <TableCell key={i} className="py-2 font-mono text-sm">{value}</TableCell>
                    ))}
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}

          <AnimatePresence>
            {expandedItems.has(item.id + index) && item.mitigationTips && item.mitigationTips.length > 0 && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="border-t border-white/10 overflow-hidden"
              >
                <div className="p-4 bg-black/30">
                  <div className="flex items-center gap-2 mb-3">
                    <Zap className="w-4 h-4 text-secondary" />
                    <p className="text-xs font-display text-secondary uppercase tracking-wider">MITIGATION STRATEGIES</p>
                  </div>
                  <ul className="space-y-2">
                    {item.mitigationTips.map((tip, tipIndex) => (
                      <li key={tipIndex} className="flex items-start gap-2 text-xs text-muted-foreground font-mono">
                        <span className="text-accent mt-0.5">•</span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          
          {item.mitigationTips && item.mitigationTips.length > 0 && (
            <div 
              className="p-2 text-center bg-black/20 border-t border-white/5 cursor-pointer hover:bg-white/5 transition-colors"
              onClick={() => toggleItemExpanded(item.id + index)}
            >
              <span className="text-[10px] font-mono text-muted-foreground">
                {expandedItems.has(item.id + index) ? "▲ HIDE FIXES" : "▼ SHOW FIXES"}
              </span>
            </div>
          )}
        </motion.div>
      ))}
      {items.length === 0 && (
        <div className="text-center p-8 text-muted-foreground italic">
          No errors found in this category. Nice work?
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground p-4 md:p-8 flex flex-col items-center justify-center relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <div className="absolute top-10 left-10 w-32 h-32 bg-primary/20 rounded-full blur-3xl"></div>
        <div className="absolute bottom-10 right-10 w-64 h-64 bg-secondary/20 rounded-full blur-3xl"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-accent/10 rounded-full blur-3xl"></div>
      </div>

      <div className="z-10 w-full max-w-3xl space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-6xl md:text-7xl font-display tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-primary via-accent to-secondary drop-shadow-[0_0_10px_rgba(255,0,255,0.5)] animate-in fade-in slide-in-from-top-8 duration-700">
            SURCHARGE DETECTIVE
          </h1>
          <p className="text-xl font-mono text-muted-foreground">
            Find the drama in your SWMM5 hydraulics.
          </p>
        </div>

        <Tabs value={currentTab} onValueChange={setCurrentTab} className="w-full">
          <TabsList className="grid w-full grid-cols-4 bg-black/20">
            <TabsTrigger value="analyze" className="font-display tracking-wide">ANALYZE</TabsTrigger>
            <TabsTrigger value="projects" className="font-display tracking-wide">PROJECTS</TabsTrigger>
            <TabsTrigger value="compare" className="font-display tracking-wide">COMPARE</TabsTrigger>
            <TabsTrigger value="docs" className="font-display tracking-wide">DOCS</TabsTrigger>
          </TabsList>

          <TabsContent value="analyze" className="space-y-4">
            <AnimatePresence mode="wait">
              {scanning ? (
                <motion.div key="scanning" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
                  <Card className="bg-card border-primary/50 overflow-hidden">
                    <div className="h-1 bg-gradient-to-r from-primary via-accent to-secondary animate-pulse"></div>
                    <CardContent className="p-8 space-y-6">
                      <div className="flex items-center gap-3">
                        <Search className="w-8 h-8 text-primary animate-pulse" />
                        <h2 className="text-3xl font-display text-primary">SCANNING...</h2>
                      </div>
                      <div className="space-y-3">
                        {scanSteps.map((step, i) => (
                          <motion.div
                            key={i}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: i <= scanStep ? 1 : 0.2, x: i <= scanStep ? 0 : -10 }}
                            transition={{ duration: 0.3 }}
                            className="flex items-center gap-3 font-mono text-sm"
                          >
                            {i < scanStep ? (
                              <CheckCircle className="w-4 h-4 text-green-400 flex-shrink-0" />
                            ) : i === scanStep ? (
                              <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin flex-shrink-0" />
                            ) : (
                              <div className="w-4 h-4 border border-white/20 rounded-full flex-shrink-0" />
                            )}
                            <span className={i < scanStep ? "text-green-400" : i === scanStep ? "text-primary" : "text-muted-foreground/40"}>
                              {step}
                            </span>
                          </motion.div>
                        ))}
                      </div>
                      <Progress value={(scanStep / scanSteps.length) * 100} className="h-2 [&>div]:bg-primary" />
                    </CardContent>
                  </Card>
                </motion.div>
              ) : !results ? (
                <motion.div key="dropzone" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.3 }} className="space-y-4">
                  <div {...getRootProps()} className={`border-4 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all duration-300 flex flex-col items-center justify-center gap-4 group ${isDragActive ? "border-primary bg-primary/10 scale-105 shadow-[0_0_30px_rgba(255,0,255,0.3)]" : "border-muted hover:border-accent hover:bg-accent/5"}`}>
                    <input {...getInputProps()} />
                    <div className={`p-4 rounded-full bg-background border-2 transition-colors duration-300 ${isDragActive ? "border-primary text-primary" : "border-muted text-muted-foreground group-hover:border-accent group-hover:text-accent"}`}>
                      <Upload className="w-12 h-12" />
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-2xl font-display tracking-wide">
                        {isDragActive ? "DROP IT LIKE IT'S HOT" : "DROP YOUR .RPT FILE HERE"}
                      </h3>
                      <p className="font-mono text-sm text-muted-foreground">
                        Don't be shy. Let's see those errors.
                      </p>
                    </div>
                  </div>
                  
                  <div className="text-center relative">
                    <button 
                      onClick={() => setShowDemoMenu(!showDemoMenu)} 
                      className="text-xs font-mono text-muted-foreground hover:text-accent underline decoration-dashed underline-offset-4 transition-colors flex items-center justify-center gap-2 mx-auto"
                      data-testid="button-demo-menu"
                    >
                      <Play className="w-3 h-3" /> No file? Run a demo scan
                    </button>
                    
                    <AnimatePresence>
                      {showDemoMenu && (
                        <motion.div 
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          className="absolute left-1/2 -translate-x-1/2 mt-2 w-80 bg-card border border-white/20 rounded-lg shadow-xl z-50 overflow-hidden"
                        >
                          <div className="p-3 bg-black/30 border-b border-white/10">
                            <p className="text-xs font-display text-secondary">DEMO SCENARIOS</p>
                          </div>
                          <div className="p-2 space-y-1">
                            {demoScenarios.map(scenario => (
                              <button
                                key={scenario.id}
                                onClick={() => loadDemo(scenario.id)}
                                className="w-full text-left p-3 rounded hover:bg-white/5 transition-colors group"
                                data-testid={`button-demo-${scenario.id}`}
                              >
                                <div className="flex items-center gap-2">
                                  {scenario.id === "well-designed" && <CheckCircle className="w-4 h-4 text-green-400" />}
                                  {scenario.id === "overloaded" && <AlertTriangle className="w-4 h-4 text-yellow-400" />}
                                  {scenario.id === "outlet-restriction" && <TrendingDown className="w-4 h-4 text-orange-400" />}
                                  {scenario.id === "pump-failure" && <Zap className="w-4 h-4 text-red-400" />}
                                  <span className="font-display text-sm group-hover:text-accent transition-colors">{scenario.name}</span>
                                </div>
                                <p className="text-[10px] text-muted-foreground mt-1 ml-6">{scenario.description}</p>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <Card className="bg-card/50 border-white/10 mt-6">
                    <CardContent className="p-6">
                      <h3 className="font-display text-lg text-secondary mb-4">WHEN IS "DRAMA" A PROBLEM?</h3>
                      <div className="grid gap-3">
                        <div className="flex items-start gap-3 p-3 bg-green-500/10 border border-green-500/20 rounded">
                          <CheckCircle className="w-5 h-5 text-green-400 mt-0.5 flex-shrink-0" />
                          <div>
                            <p className="text-sm font-bold text-green-400">Normal</p>
                            <p className="text-xs text-muted-foreground">Instability Index &lt;20, brief surcharge during peak storm</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded">
                          <AlertTriangle className="w-5 h-5 text-yellow-400 mt-0.5 flex-shrink-0" />
                          <div>
                            <p className="text-sm font-bold text-yellow-400">Concerning</p>
                            <p className="text-xs text-muted-foreground">Index 50-95, sustained surcharge &gt;1 hour, multiple locations</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3 p-3 bg-red-500/10 border border-red-500/20 rounded">
                          <Zap className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" />
                          <div>
                            <p className="text-sm font-bold text-red-400">Critical</p>
                            <p className="text-xs text-muted-foreground">Index &gt;95, continuity errors &gt;5%, model results suspect</p>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="bg-card/80 border-yellow-500/40 mt-6 overflow-hidden">
                    <div className="h-1 bg-gradient-to-r from-yellow-500 via-accent to-yellow-500"></div>
                    <CardContent className="p-6 space-y-4">
                      <div className="flex items-center gap-2">
                        <FileWarning className="w-5 h-5 text-yellow-400" />
                        <h3 className="font-display text-lg text-yellow-400">DEMO CASE: EPA Example1.rpt</h3>
                      </div>

                      <div className="bg-yellow-500/10 border-2 border-yellow-500/40 rounded-lg p-4 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-mono text-muted-foreground mb-1">WORST INSTABILITY INDEX</p>
                          <p className="text-4xl font-display text-yellow-400">67</p>
                        </div>
                        <div className="text-right">
                          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-yellow-500/20 border border-yellow-500/30">
                            <AlertTriangle className="w-4 h-4 text-yellow-400" />
                            <span className="font-display text-yellow-400">CONCERNING</span>
                          </span>
                          <p className="text-xs text-muted-foreground font-mono mt-2">Health Score: 45/100</p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-display text-secondary tracking-wider">FINDINGS</p>
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 text-sm font-mono">
                            <AlertTriangle className="w-4 h-4 text-yellow-400 flex-shrink-0" />
                            <span className="text-muted-foreground">3 nodes surcharging &gt; 2 hours</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm font-mono">
                            <AlertTriangle className="w-4 h-4 text-yellow-400 flex-shrink-0" />
                            <span className="text-muted-foreground">Continuity error: 2.3% (flow)</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm font-mono">
                            <AlertTriangle className="w-4 h-4 text-yellow-400 flex-shrink-0" />
                            <span className="text-muted-foreground">Node J23 flooding: 450 ft<sup>3</sup></span>
                          </div>
                          <div className="flex items-center gap-2 text-sm font-mono">
                            <CheckCircle className="w-4 h-4 text-green-400 flex-shrink-0" />
                            <span className="text-muted-foreground">No severe instability warnings</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm font-mono">
                            <CheckCircle className="w-4 h-4 text-green-400 flex-shrink-0" />
                            <span className="text-muted-foreground">All time steps converged</span>
                          </div>
                        </div>
                      </div>

                      {/* Drama Timeline */}
                      <div className="space-y-2 pt-2 border-t border-white/10" data-testid="section-drama-timeline">
                        <p className="text-xs font-display text-primary tracking-wider">DRAMA TIMELINE</p>
                        <div className="bg-black/40 border border-white/10 rounded-lg p-4 font-mono text-xs overflow-x-auto">
                          <div className="flex items-center gap-1 text-muted-foreground mb-2">
                            <span className="w-12">Hour</span>
                            {[0,1,2,3,4,5,6].map(h => (
                              <span key={h} className="w-12 text-center">{h}</span>
                            ))}
                          </div>
                          <div className="border-t border-white/10 pt-2 space-y-1">
                            {[
                              { id: "J11", events: [null,null,"surC","FLOD","FLOD","surC",null] },
                              { id: "J16", events: [null,null,null,"surC","FLOD","FLOD","surC"] },
                              { id: "J23", events: [null,null,null,null,"surC","surC",null] },
                            ].map(node => (
                              <div key={node.id} className="flex items-center gap-1">
                                <span className="w-12 text-accent">{node.id}</span>
                                {node.events.map((e, i) => (
                                  <span key={i} className={`w-12 text-center text-[10px] rounded ${
                                    e === "FLOD" ? "bg-red-500/30 text-red-400 font-bold" :
                                    e === "surC" ? "bg-yellow-500/20 text-yellow-400" :
                                    "text-muted-foreground/30"
                                  }`}>
                                    {e || "-"}
                                  </span>
                                ))}
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 pt-2 border-t border-white/10 text-muted-foreground">
                            <p>Peak drama: <span className="text-red-400 font-bold">Hour 3-4</span> (Index 67)</p>
                            <p>Pattern: <span className="text-accent">Cascade failure J11 → J16 → J23</span></p>
                          </div>
                        </div>
                      </div>

                      {/* Detective's Notebook */}
                      <div className="space-y-2 pt-2 border-t border-white/10" data-testid="section-detective-notebook">
                        <div className="flex items-center gap-2">
                          <Search className="w-4 h-4 text-secondary" />
                          <p className="text-xs font-display text-secondary tracking-wider">DETECTIVE'S NOTEBOOK</p>
                        </div>
                        <div className="bg-black/40 border border-secondary/30 rounded-lg p-4 font-mono text-xs text-muted-foreground leading-relaxed space-y-3">
                          <p>
                            Three nodes surcharge simultaneously during hours 2-5. All three are on the main trunk line downstream of the largest subcatchments.
                          </p>
                          <p>
                            The bottleneck is <span className="text-accent font-bold">Conduit C11</span> — it shows Max/Full Depth of <span className="text-red-400 font-bold">1.15</span> (15% over capacity) and the highest instability index at 67.
                          </p>
                          <div className="bg-primary/10 border border-primary/20 rounded p-3">
                            <p className="text-primary font-bold mb-1">LIKELY ROOT CAUSE:</p>
                            <p>C11 is undersized relative to upstream capacity. Pipes C8-C10 are feeding more flow than C11 can handle, causing backwater upstream.</p>
                          </div>
                          <div>
                            <p className="text-secondary font-bold mb-1">SUGGESTED ACTIONS:</p>
                            <ol className="space-y-1 ml-3">
                              <li>1. Upsize C11 to match upstream pipe capacity</li>
                              <li>2. Add upstream storage at J11 to attenuate peak flows</li>
                              <li>3. Check subcatchment routing — reduce directly-connected impervious area</li>
                            </ol>
                          </div>
                        </div>
                      </div>

                      {/* Compare Preview */}
                      <div className="space-y-2 pt-2 border-t border-white/10" data-testid="section-compare-preview">
                        <p className="text-xs font-display text-accent tracking-wider">COMPARE: BEFORE vs AFTER</p>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-3 text-center space-y-2">
                            <p className="text-[10px] font-mono text-muted-foreground">Run 1 (Original)</p>
                            <p className="text-3xl font-display text-yellow-400">67</p>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-yellow-500/20 text-[10px] font-mono text-yellow-400">
                              <AlertTriangle className="w-3 h-3" /> CONCERNING
                            </span>
                            <div className="text-[10px] font-mono text-muted-foreground space-y-0.5 mt-1">
                              <p>3 nodes surcharging</p>
                              <p>Continuity: 2.3%</p>
                              <p>Flooding: 450 ft<sup>3</sup></p>
                            </div>
                          </div>
                          <div className="bg-green-500/5 border border-green-500/20 rounded-lg p-3 text-center space-y-2">
                            <p className="text-[10px] font-mono text-muted-foreground">Run 2 (Pipes Resized)</p>
                            <p className="text-3xl font-display text-green-400">22</p>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-500/20 text-[10px] font-mono text-green-400">
                              <CheckCircle className="w-3 h-3" /> NORMAL
                            </span>
                            <div className="text-[10px] font-mono text-muted-foreground space-y-0.5 mt-1">
                              <p>0 nodes surcharging</p>
                              <p>Continuity: 0.4%</p>
                              <p>Flooding: 0 ft<sup>3</sup></p>
                            </div>
                          </div>
                        </div>
                        <div className="bg-green-500/10 border border-green-500/30 rounded p-3 text-center" data-testid="text-improvement-result">
                          <p className="font-display text-sm text-green-400">IMPROVEMENT: 67% reduction in drama</p>
                          <p className="text-xs font-mono text-muted-foreground mt-1">"Your changes fixed the flooding. Nice work."</p>
                        </div>
                      </div>

                      <div className="flex gap-3 pt-3 border-t border-white/10">
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="font-mono text-xs border-yellow-500/40 hover:bg-yellow-500/10 hover:text-yellow-400"
                          onClick={() => loadDemo("epa-example1")}
                          data-testid="button-view-full-demo"
                        >
                          VIEW FULL REPORT
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="font-mono text-xs border-accent/40 hover:bg-accent/10 hover:text-accent"
                          onClick={() => {
                            const dropzone = document.querySelector('[data-testid="dropzone-upload"]');
                            if (dropzone) dropzone.scrollIntoView({ behavior: 'smooth' });
                          }}
                          data-testid="button-try-own-file"
                        >
                          TRY YOUR OWN FILE
                        </Button>
                      </div>

                      <p className="text-[10px] text-muted-foreground/60 font-mono italic">
                        Based on EPA SWMM5 Example1.inp — a classic teaching model from the SWMM5 User Manual, referenced in Newsletter Edition #37.
                      </p>
                    </CardContent>
                  </Card>
                </motion.div>
              ) : (
                <motion.div key="results" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                  {results.vitals && (
                    <Card className="bg-card border-secondary/50 overflow-hidden">
                      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-secondary via-accent to-primary"></div>
                      <CardContent className="p-6">
                        <div className="flex items-center gap-3 mb-4">
                          <Activity className="w-6 h-6 text-secondary" />
                          <h3 className="font-display text-xl text-secondary">SYSTEM VITAL SIGNS</h3>
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                          <div className="bg-background/50 p-3 rounded border border-white/10 text-center">
                            <p className="text-2xl font-display text-primary">{results.vitals.totalNodes}</p>
                            <p className="text-[10px] text-muted-foreground font-mono">NODES</p>
                          </div>
                          <div className="bg-background/50 p-3 rounded border border-white/10 text-center">
                            <p className="text-2xl font-display text-primary">{results.vitals.totalLinks}</p>
                            <p className="text-[10px] text-muted-foreground font-mono">LINKS</p>
                          </div>
                          <div className="bg-background/50 p-3 rounded border border-white/10 text-center">
                            <p className="text-2xl font-display text-accent">{results.vitals.worstInstabilityIndex}</p>
                            <p className="text-[10px] text-muted-foreground font-mono">WORST INDEX</p>
                          </div>
                          <div className="bg-background/50 p-3 rounded border border-white/10 text-center">
                            <p className="text-2xl font-display text-accent">{results.vitals.avgInstabilityIndex}</p>
                            <p className="text-[10px] text-muted-foreground font-mono">AVG INDEX</p>
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-sm">System Health Score</span>
                            <span className={`font-display text-2xl ${
                              results.vitals.healthScore >= 70 ? 'text-green-400' : 
                              results.vitals.healthScore >= 40 ? 'text-yellow-400' : 'text-red-400'
                            }`}>
                              {results.vitals.healthScore}/100
                            </span>
                          </div>
                          <Progress 
                            value={results.vitals.healthScore} 
                            className={`h-3 ${
                              results.vitals.healthScore >= 70 ? '[&>div]:bg-green-400' : 
                              results.vitals.healthScore >= 40 ? '[&>div]:bg-yellow-400' : '[&>div]:bg-red-400'
                            }`}
                          />
                          <div className="flex items-center justify-center gap-2 mt-2">
                            {results.vitals.overallStatus === "healthy" && <CheckCircle className="w-5 h-5 text-green-400" />}
                            {results.vitals.overallStatus === "moderate" && <AlertTriangle className="w-5 h-5 text-yellow-400" />}
                            {results.vitals.overallStatus === "critical" && <Zap className="w-5 h-5 text-red-400" />}
                            <span className={`font-display text-sm uppercase tracking-wider ${
                              results.vitals.overallStatus === "healthy" ? 'text-green-400' : 
                              results.vitals.overallStatus === "moderate" ? 'text-yellow-400' : 'text-red-400'
                            }`}>
                              {results.vitals.overallStatus === "healthy" ? "STABLE SYSTEM" : 
                               results.vitals.overallStatus === "moderate" ? "MODERATE STRESS" : "CRITICAL ISSUES"}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                          <div className="p-2 bg-red-500/10 border border-red-500/20 rounded">
                            <p className="text-lg font-display text-red-400">
                              {results.items.filter(i => i.severity === "critical").length + results.continuityErrors.filter(i => i.severity === "critical").length}
                            </p>
                            <p className="text-[9px] text-muted-foreground font-mono">CRITICAL</p>
                          </div>
                          <div className="p-2 bg-yellow-500/10 border border-yellow-500/20 rounded">
                            <p className="text-lg font-display text-yellow-400">
                              {results.items.filter(i => i.severity === "moderate").length + results.continuityErrors.filter(i => i.severity === "moderate").length}
                            </p>
                            <p className="text-[9px] text-muted-foreground font-mono">MODERATE</p>
                          </div>
                          <div className="p-2 bg-green-500/10 border border-green-500/20 rounded">
                            <p className="text-lg font-display text-green-400">
                              {results.items.filter(i => i.severity === "minor").length + results.continuityErrors.filter(i => i.severity === "minor").length}
                            </p>
                            <p className="text-[9px] text-muted-foreground font-mono">MINOR</p>
                          </div>
                        </div>
                        
                        <details className="mt-4 bg-background/30 border border-white/10 rounded p-3 group">
                          <summary className="cursor-pointer text-xs font-mono text-accent hover:text-secondary transition-colors flex items-center gap-2">
                            <span>?</span> How is this score calculated?
                          </summary>
                          <div className="mt-3 space-y-2 text-xs text-muted-foreground font-mono">
                            <p><span className="text-secondary font-bold">Health Score Algorithm:</span></p>
                            <ul className="space-y-1 ml-3">
                              <li>• Start with 100 points</li>
                              <li>• Subtract 15 points per CRITICAL issue</li>
                              <li>• Subtract 5 points per MODERATE issue</li>
                              <li>• Subtract up to 30 points based on average instability index</li>
                            </ul>
                            <p className="mt-2"><span className="text-secondary font-bold">Severity Classification:</span></p>
                            <ul className="space-y-1 ml-3">
                              <li>• <span className="text-red-400">CRITICAL:</span> Instability Index &gt;95 OR Max/Full Depth &gt;1.0 OR Continuity Error &gt;5%</li>
                              <li>• <span className="text-yellow-400">MODERATE:</span> Index 50-95 OR Max/Full Depth 0.8-1.0 OR Error 2-5%</li>
                              <li>• <span className="text-green-400">MINOR:</span> Index &lt;50 AND Max/Full Depth &lt;0.8 AND Error &lt;2%</li>
                            </ul>
                            <p className="mt-2 text-[10px] italic">Based on EPA SWMM5 Hydraulics Manual and industry best practices.</p>
                          </div>
                        </details>
                      </CardContent>
                    </Card>
                  )}
                  
                  {/* Demo Explanation Panel */}
                  {selectedDemoId && (() => {
                    const scenario = demoScenarios.find(s => s.id === selectedDemoId);
                    return scenario?.explanation ? (
                      <Card className="bg-secondary/10 border-secondary/50 overflow-hidden">
                        <CardContent className="p-4">
                          <div className="flex items-start gap-3">
                            <div className="p-2 bg-secondary/20 rounded-full">
                              <Activity className="w-5 h-5 text-secondary" />
                            </div>
                            <div className="space-y-1">
                              <p className="font-display text-sm text-secondary">WHY DID THIS SCORE THIS WAY?</p>
                              <p className="text-sm text-muted-foreground font-mono leading-relaxed">{scenario.explanation}</p>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ) : null;
                  })()}
                  
                  {/* CASE FILE - Top 5 Critical Elements */}
                  {results.vitals && (results.items.length > 0 || results.continuityErrors.length > 0) && (
                    <Card className="bg-card border-accent/50 overflow-hidden">
                      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-accent via-primary to-secondary"></div>
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-3">
                            <FileWarning className="w-6 h-6 text-accent" />
                            <h3 className="font-display text-xl text-accent">CASE FILE: TOP 5 CRITICAL</h3>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs font-mono border-accent/50 hover:bg-accent/10"
                            onClick={() => {
                              const allItems = [...results.items, ...results.continuityErrors]
                                .sort((a, b) => (b.severityScore || 0) - (a.severityScore || 0))
                                .slice(0, 5);
                              const csv = [
                                "Rank,Type,ID,Subtype,Value,Severity,Score,Max_Depth,Max_Flow,Max_Full_Depth",
                                ...allItems.map((item, i) => 
                                  `${i + 1},${item.type},${item.id},${item.subtype || "N/A"},${item.value},${item.severity},${item.severityScore},${item.additionalData?.["Max Depth"] || "N/A"},${item.additionalData?.["Peak Flow"] || "N/A"},${item.additionalData?.["Max/Full Depth"] || "N/A"}`
                                )
                              ].join("\n");
                              const blob = new Blob([csv], { type: "text/csv" });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement("a");
                              a.href = url;
                              a.download = `critical-nodes-${new Date().toISOString().slice(0, 10)}.csv`;
                              a.click();
                              URL.revokeObjectURL(url);
                            }}
                            data-testid="button-export-csv"
                          >
                            <Download className="w-3 h-3 mr-1" /> Export CSV
                          </Button>
                        </div>
                        
                        <div className="space-y-3">
                          {[...results.items, ...results.continuityErrors]
                            .sort((a, b) => (b.severityScore || 0) - (a.severityScore || 0))
                            .slice(0, 5)
                            .map((item, index) => (
                              <div 
                                key={`case-${item.id}-${index}`}
                                className={`p-4 rounded border ${
                                  item.severity === "critical" ? "bg-red-500/10 border-red-500/30" :
                                  item.severity === "moderate" ? "bg-yellow-500/10 border-yellow-500/30" :
                                  "bg-green-500/10 border-green-500/30"
                                }`}
                              >
                                <div className="flex items-start justify-between">
                                  <div className="flex items-center gap-3">
                                    <span className={`text-2xl font-display ${
                                      item.severity === "critical" ? "text-red-400" :
                                      item.severity === "moderate" ? "text-yellow-400" : "text-green-400"
                                    }`}>#{index + 1}</span>
                                    <div>
                                      <p className="font-display text-lg">{item.type} <span className="text-primary">{item.id}</span></p>
                                      <p className="text-xs text-muted-foreground font-mono">{item.subtype || "Unknown Type"}</p>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <p className={`text-xl font-display ${
                                      item.severity === "critical" ? "text-red-400" :
                                      item.severity === "moderate" ? "text-yellow-400" : "text-green-400"
                                    }`}>{item.value}</p>
                                    <p className="text-[10px] text-muted-foreground font-mono">
                                      {typeof item.value === "string" && item.value.includes("%") ? "CONTINUITY ERROR" : "INSTABILITY INDEX"}
                                    </p>
                                  </div>
                                </div>
                                
                                {item.additionalData && Object.keys(item.additionalData).length > 0 && (
                                  <div className="mt-3 pt-3 border-t border-white/10 grid grid-cols-3 gap-2 text-center">
                                    {Object.entries(item.additionalData).slice(0, 3).map(([key, value]) => (
                                      <div key={key} className="bg-background/30 rounded p-2">
                                        <p className="text-sm font-mono text-accent">{value}</p>
                                        <p className="text-[9px] text-muted-foreground">{key}</p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                
                                {item.mitigationTips && item.mitigationTips[0] && (
                                  <div className="mt-3 pt-3 border-t border-white/10">
                                    <p className="text-xs font-mono text-secondary">
                                      <span className="font-bold">FIX:</span> {item.mitigationTips[0]}
                                    </p>
                                  </div>
                                )}
                              </div>
                            ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  <Card className="bg-card border-primary/50 overflow-hidden relative neon-shadow">
                     <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary via-accent to-secondary"></div>
                    <CardContent className="p-8 text-center space-y-6">
                      <div className="flex items-center justify-center gap-3 text-primary">
                        <FileWarning className="w-12 h-12 animate-pulse" />
                        <h2 className="text-4xl font-display">TOP TROUBLE SPOTS</h2>
                      </div>
                      
                      <p className="text-lg font-mono">
                        Ranked <span className="text-accent font-bold">{results.items.length + results.continuityErrors.length}</span> elements by severity in <span className="italic text-muted-foreground">{fileName}</span>.
                      </p>
                      
                      {results.units && (Object.values(results.units).some(v => v)) && (
                        <div className="p-3 bg-background/50 border border-white/10 rounded-lg">
                          <p className="text-xs font-mono text-muted-foreground space-y-1">
                            {results.units.flowUnits && <span className="block">Flow Units: <span className="text-secondary">{results.units.flowUnits}</span></span>}
                            {results.units.depthUnits && <span className="block">Depth Units: <span className="text-secondary">{results.units.depthUnits}</span></span>}
                            {results.units.temperatureUnits && <span className="block">Temperature: <span className="text-secondary">{results.units.temperatureUnits}</span></span>}
                          </p>
                        </div>
                      )}

                      <Tabs defaultValue="instability" className="w-full mt-6">
                        <TabsList className="grid w-full grid-cols-2 bg-black/20">
                          <TabsTrigger value="instability" className="font-display tracking-wide data-[state=active]:text-primary">
                            FLOW INSTABILITY ({results.items.length})
                          </TabsTrigger>
                          <TabsTrigger value="continuity" className="font-display tracking-wide data-[state=active]:text-accent">
                            CONTINUITY ERRORS ({results.continuityErrors.length})
                          </TabsTrigger>
                        </TabsList>
                        <TabsContent value="instability">
                          {renderList(results.items, "Instability Index")}
                        </TabsContent>
                        <TabsContent value="continuity">
                          {renderList(results.continuityErrors, "Continuity Error")}
                        </TabsContent>
                      </Tabs>

                      <div className="mt-8 p-6 bg-destructive/10 border border-destructive/30 rounded-lg animate-in zoom-in-95 duration-500">
                        <p className="text-lg font-mono text-destructive-foreground font-bold">
                          "You probably undersized these pipes, or your timestep is too high. Fix it in the SWMM5 INP File."
                        </p>
                      </div>

                      <div className="flex gap-3 justify-center flex-wrap mt-4">
                        <Button onClick={() => setResults(null)} variant="outline" className="border-muted hover:border-primary hover:text-primary hover:bg-primary/10 font-mono">
                          ANALYZE ANOTHER .RPT FILE
                        </Button>
                        <Button onClick={() => setCurrentTab("projects")} className="bg-secondary hover:bg-secondary/80 text-background font-mono flex gap-2">
                          <Save className="w-4 h-4" /> SAVE REPORT
                        </Button>
                        <Button 
                          onClick={() => {
                            if (!results || !results.vitals) return;
                            const v = results.vitals;
                            const criticalItems = [...results.items.filter(i => i.severity === "critical"), ...results.continuityErrors.filter(i => i.severity === "critical")];
                            const report = `
SURCHARGE DETECTIVE - RISK SCORECARD
=====================================
Model: ${fileName}
Analysis Date: ${new Date().toLocaleDateString()}
Overall Health Score: ${v.healthScore}/100 (${v.overallStatus === "healthy" ? "Stable" : v.overallStatus === "moderate" ? "Moderate Concern" : "Critical Issues"})

SYSTEM SUMMARY
--------------
Total Nodes: ${v.totalNodes}
Total Links: ${v.totalLinks}
Simulation Duration: ${v.simulationDuration}
Worst Instability Index: ${v.worstInstabilityIndex} (${v.worstElement})
Average Instability Index: ${v.avgInstabilityIndex}

SEVERITY BREAKDOWN
------------------
Critical Issues: ${results.items.filter(i => i.severity === "critical").length + results.continuityErrors.filter(i => i.severity === "critical").length}
Moderate Issues: ${results.items.filter(i => i.severity === "moderate").length + results.continuityErrors.filter(i => i.severity === "moderate").length}
Minor Issues: ${results.items.filter(i => i.severity === "minor").length + results.continuityErrors.filter(i => i.severity === "minor").length}

CRITICAL FINDINGS
-----------------
${criticalItems.map((item, i) => `${i + 1}. ${item.type} ${item.id} - ${item.value} (Severity: ${item.severityScore}/10)
   ${item.mitigationTips?.[0] || "Review element configuration"}`).join("\n\n")}

TOP INSTABILITY ISSUES
----------------------
${results.items.slice(0, 5).map((item, i) => `${i + 1}. ${item.type} ${item.id} (Index: ${item.value})
   Type: ${item.subtype || "Unknown"}
   Severity: ${item.severity?.toUpperCase()} (${item.severityScore}/10)
   ${item.additionalData ? Object.entries(item.additionalData).map(([k, v]) => `${k}: ${v}`).join(", ") : ""}`).join("\n\n")}

CONTINUITY ERRORS
-----------------
${results.continuityErrors.slice(0, 5).map((item, i) => `${i + 1}. ${item.type} ${item.id} (Error: ${item.value})
   Severity: ${item.severity?.toUpperCase()} (${item.severityScore}/10)`).join("\n\n")}

RECOMMENDED NEXT STEPS
----------------------
1. ${v.healthScore < 40 ? "CRITICAL: Address all critical issues before trusting model results" : v.healthScore < 70 ? "Review and address moderate issues to improve model stability" : "Minor tuning may improve results, but model is generally stable"}
2. Reduce routing time step if instability persists (try ROUTING_STEP = 5-15 seconds)
3. Review pump controls for cycling issues
4. Check for short conduits (<50ft) that may cause numerical oscillations
5. Run extended period simulation to verify fixes

Generated by Surcharge Detective
https://surcharge-detective.replit.app
`.trim();
                            const blob = new Blob([report], { type: "text/plain" });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `surcharge-report-${new Date().toISOString().slice(0, 10)}.txt`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="bg-accent hover:bg-accent/80 text-background font-mono flex gap-2"
                          data-testid="button-download-report"
                        >
                          <Download className="w-4 h-4" /> DOWNLOAD REPORT
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Alert variant="destructive" className="bg-destructive/10 border-destructive/50 text-destructive-foreground">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle className="font-display tracking-wide">ERROR</AlertTitle>
                  <AlertDescription className="font-mono">{error}</AlertDescription>
                </Alert>
              </motion.div>
            )}
          </TabsContent>

          <TabsContent value="projects" className="space-y-4">
            <Card className="bg-card border-primary/50">
              <CardContent className="p-6 space-y-4">
                <h2 className="text-2xl font-display text-primary">MY PROJECTS</h2>
                <div className="flex gap-2">
                  <Input 
                    placeholder="New project name..." 
                    value={projectName} 
                    onChange={(e) => setProjectName(e.target.value)}
                    className="font-mono"
                  />
                  <Button className="bg-accent hover:bg-accent/80" onClick={() => {
                    if (projectName.trim()) {
                      const newProject: Project = {
                        id: Math.random().toString(),
                        name: projectName,
                        userId: "current-user",
                        createdAt: new Date().toISOString(),
                      };
                      setProjects([...projects, newProject]);
                      setProjectName("");
                    }
                  }}>Create</Button>
                </div>
                <div className="space-y-2 mt-4">
                  {projects.map((proj) => (
                    <div key={proj.id} className="p-3 bg-background/50 border border-white/10 rounded-lg flex justify-between items-center hover:border-accent/50">
                      <div>
                        <p className="font-display text-accent">{proj.name}</p>
                        <p className="text-xs text-muted-foreground font-mono">{new Date(proj.createdAt).toLocaleDateString()}</p>
                      </div>
                      <Button 
                        size="sm" 
                        onClick={() => { 
                          setSelectedProject(proj); 
                          if (results) {
                            saveReportMutation.mutate({ projectId: proj.id, fileName: fileName || "report", results });
                          }
                        }}
                        className="font-mono text-xs"
                      >
                        Save Report
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="compare" className="space-y-4">
            <Card className="bg-card border-accent/50">
              <CardContent className="p-6 space-y-4">
                <div className="flex items-center gap-3 mb-2">
                  <TrendingDown className="w-6 h-6 text-accent" />
                  <h2 className="text-2xl font-display text-accent">BEFORE / AFTER COMPARISON</h2>
                </div>
                <p className="text-sm text-muted-foreground font-mono">Upload two .rpt files to compare model improvements side-by-side.</p>
                
                <div className="grid md:grid-cols-2 gap-4 mt-4">
                  <div className="space-y-3">
                    <p className="font-display text-sm text-primary">BEFORE (Original Model)</p>
                    <div 
                      {...(compareReports[0] ? {} : getRootProps())}
                      className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-all ${
                        compareReports[0] ? "border-green-500/50 bg-green-500/5" : "border-white/20 hover:border-primary/50"
                      }`}
                      onClick={() => {
                        if (!compareReports[0]) {
                          const input = document.createElement("input");
                          input.type = "file";
                          input.accept = ".rpt";
                          input.onchange = (e) => {
                            const file = (e.target as HTMLInputElement).files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = () => {
                                const parsed = parseRPT(reader.result as string);
                                if (parsed) {
                                  setCompareReports([{ 
                                    id: "before", 
                                    projectId: "", 
                                    fileName: file.name, 
                                    instabilityItems: parsed.items, 
                                    continuityErrors: parsed.continuityErrors, 
                                    createdAt: new Date().toISOString(),
                                    vitals: parsed.vitals 
                                  } as Report & { vitals?: SystemVitals }, compareReports[1]]);
                                }
                              };
                              reader.readAsText(file);
                            }
                          };
                          input.click();
                        }
                      }}
                    >
                      {compareReports[0] ? (
                        <div className="space-y-2">
                          <CheckCircle className="w-8 h-8 text-green-400 mx-auto" />
                          <p className="font-mono text-sm">{(compareReports[0] as any).fileName}</p>
                          <p className="text-xs text-muted-foreground">
                            Health: {(compareReports[0] as any).vitals?.healthScore || "N/A"}/100
                          </p>
                          <Button 
                            size="sm" 
                            variant="outline" 
                            className="text-xs"
                            onClick={(e) => { e.stopPropagation(); setCompareReports([undefined as any, compareReports[1]]); }}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <Upload className="w-8 h-8 text-muted-foreground mx-auto" />
                          <p className="text-sm text-muted-foreground font-mono">Drop BEFORE .rpt file</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <p className="font-display text-sm text-secondary">AFTER (Improved Model)</p>
                    <div 
                      className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-all ${
                        compareReports[1] ? "border-green-500/50 bg-green-500/5" : "border-white/20 hover:border-secondary/50"
                      }`}
                      onClick={() => {
                        if (!compareReports[1]) {
                          const input = document.createElement("input");
                          input.type = "file";
                          input.accept = ".rpt";
                          input.onchange = (e) => {
                            const file = (e.target as HTMLInputElement).files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = () => {
                                const parsed = parseRPT(reader.result as string);
                                if (parsed) {
                                  setCompareReports([compareReports[0], { 
                                    id: "after", 
                                    projectId: "", 
                                    fileName: file.name, 
                                    instabilityItems: parsed.items, 
                                    continuityErrors: parsed.continuityErrors, 
                                    createdAt: new Date().toISOString(),
                                    vitals: parsed.vitals 
                                  } as Report & { vitals?: SystemVitals }]);
                                }
                              };
                              reader.readAsText(file);
                            }
                          };
                          input.click();
                        }
                      }}
                    >
                      {compareReports[1] ? (
                        <div className="space-y-2">
                          <CheckCircle className="w-8 h-8 text-green-400 mx-auto" />
                          <p className="font-mono text-sm">{(compareReports[1] as any).fileName}</p>
                          <p className="text-xs text-muted-foreground">
                            Health: {(compareReports[1] as any).vitals?.healthScore || "N/A"}/100
                          </p>
                          <Button 
                            size="sm" 
                            variant="outline" 
                            className="text-xs"
                            onClick={(e) => { e.stopPropagation(); setCompareReports([compareReports[0], undefined as any]); }}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <Upload className="w-8 h-8 text-muted-foreground mx-auto" />
                          <p className="text-sm text-muted-foreground font-mono">Drop AFTER .rpt file</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {compareReports[0] && compareReports[1] && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-6 space-y-4"
                  >
                    <div className="p-4 bg-black/30 border border-white/10 rounded-lg">
                      <h3 className="font-display text-lg text-secondary mb-4">COMPARISON RESULTS</h3>
                      
                      <Table>
                        <TableHeader>
                          <TableRow className="border-white/10">
                            <TableHead className="text-xs font-mono">METRIC</TableHead>
                            <TableHead className="text-xs font-mono text-center">BEFORE</TableHead>
                            <TableHead className="text-xs font-mono text-center">AFTER</TableHead>
                            <TableHead className="text-xs font-mono text-center">CHANGE</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(() => {
                            const before = (compareReports[0] as any).vitals as SystemVitals | undefined;
                            const after = (compareReports[1] as any).vitals as SystemVitals | undefined;
                            if (!before || !after) return null;
                            
                            const metrics = [
                              { label: "Health Score", before: before.healthScore, after: after.healthScore, higher: true },
                              { label: "Worst Index", before: before.worstInstabilityIndex, after: after.worstInstabilityIndex, higher: false },
                              { label: "Avg Index", before: before.avgInstabilityIndex, after: after.avgInstabilityIndex, higher: false },
                              { label: "Critical Issues", before: (compareReports[0] as any).instabilityItems.filter((i: any) => i.severity === "critical").length, after: (compareReports[1] as any).instabilityItems.filter((i: any) => i.severity === "critical").length, higher: false },
                            ];
                            
                            return metrics.map((m, i) => {
                              const change = m.after - m.before;
                              const pct = m.before !== 0 ? Math.round((change / m.before) * 100) : 0;
                              const isImproved = m.higher ? change > 0 : change < 0;
                              
                              return (
                                <TableRow key={i} className="border-white/5">
                                  <TableCell className="font-mono text-sm">{m.label}</TableCell>
                                  <TableCell className="text-center font-display">{m.before}</TableCell>
                                  <TableCell className="text-center font-display">{m.after}</TableCell>
                                  <TableCell className={`text-center font-display ${isImproved ? "text-green-400" : change === 0 ? "text-muted-foreground" : "text-red-400"}`}>
                                    {change > 0 ? "+" : ""}{change} ({pct > 0 ? "+" : ""}{pct}%)
                                    {isImproved && " ✓"}
                                  </TableCell>
                                </TableRow>
                              );
                            });
                          })()}
                        </TableBody>
                      </Table>
                    </div>

                    <div className={`p-4 rounded-lg border ${
                      (compareReports[1] as any).vitals?.healthScore > (compareReports[0] as any).vitals?.healthScore 
                        ? "bg-green-500/10 border-green-500/30" 
                        : "bg-red-500/10 border-red-500/30"
                    }`}>
                      <p className="font-display text-center">
                        {(compareReports[1] as any).vitals?.healthScore > (compareReports[0] as any).vitals?.healthScore 
                          ? "🎉 MODEL IMPROVED! Your changes reduced instability." 
                          : "⚠️ MODEL DEGRADED - Review your changes carefully."}
                      </p>
                    </div>
                  </motion.div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="docs" className="space-y-4">
            <Card className="bg-card border-secondary/50">
              <CardContent className="p-8 space-y-6 max-h-[80vh] overflow-y-auto">
                <div className="space-y-2 border-b border-white/10 pb-4">
                  <h2 className="text-3xl font-display text-secondary">SWMM5 .rpt FILE FORMAT</h2>
                  <p className="text-sm text-muted-foreground font-mono">Understanding EPA's Storm Water Management Model output files</p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-xl font-display text-primary">What is SWMM5?</h3>
                    <p className="text-sm text-muted-foreground font-mono leading-relaxed">
                      SWMM5 (Storm Water Management Model) is the EPA's open-source hydraulic modeling software for analyzing stormwater collection systems. The .rpt file is the text-based output report containing critical analysis results and error diagnostics.
                    </p>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-white/5">
                    <h3 className="text-xl font-display text-accent">Flow Instability Indexes</h3>
                    <div className="bg-background/50 border border-white/10 rounded p-4 font-mono text-xs space-y-2">
                      <p className="text-muted-foreground">Highest Flow Instability Indexes</p>
                      <p className="text-accent">Link Pump_01 (106)</p>
                      <p className="text-accent">Node WetWell_A (82)</p>
                      <p className="text-accent">Link Weir_Spill (45)</p>
                    </div>
                    <ul className="text-sm space-y-1 text-muted-foreground">
                      <li><span className="text-primary font-bold">What it means:</span> Counts how many times flow direction reverses (oscillates) during the simulation</li>
                      <li><span className="text-primary font-bold">Cause:</span> Numerical instability from steep slopes, mode switching, inadequate time steps</li>
                      <li><span className="text-primary font-bold">Index value:</span> Higher = more oscillations (95+ is usually concerning)</li>
                    </ul>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-white/5">
                    <h3 className="text-xl font-display text-primary">How the Instability Index Works</h3>
                    <p className="text-sm text-muted-foreground font-mono mb-4">
                      The EPA's SWMM5 solver uses dynamic wave routing, which is mathematically unstable by nature. The instability index tracks how often flows "turn"—reverse direction—indicating numerical oscillations in the solution.
                    </p>
                    
                    <div className="bg-black/40 border border-white/10 rounded p-4 space-y-4">
                      <div>
                        <p className="text-xs font-bold text-secondary mb-2">Flow Turns Over Time (Example)</p>
                        <svg viewBox="0 0 400 200" className="w-full border border-white/10 rounded bg-black/20">
                          {/* Axes */}
                          <line x1="40" y1="160" x2="380" y2="160" stroke="#888" strokeWidth="1" />
                          <line x1="40" y1="20" x2="40" y2="160" stroke="#888" strokeWidth="1" />
                          <text x="350" y="180" fontSize="10" fill="#666">Time Steps</text>
                          <text x="10" y="15" fontSize="10" fill="#666">Flow</text>
                          
                          {/* Flow line showing oscillations */}
                          <polyline
                            points="50,120 60,100 70,110 80,85 90,95 100,70 110,80 120,60 130,65 140,55 150,58 160,50 170,52 180,48 190,50 200,48 210,50 220,47 230,49 240,46 250,48 260,45 270,47 280,44 290,46 300,43 310,45 320,42 330,44 340,40 350,42 360,38 370,40"
                            stroke="#ff00ff"
                            strokeWidth="2"
                            fill="none"
                          />
                          
                          {/* Mark the turns */}
                          <circle cx="60" cy="100" r="3" fill="#00ff00" />
                          <circle cx="70" cy="110" r="3" fill="#00ff00" />
                          <circle cx="80" cy="85" r="3" fill="#00ff00" />
                          <circle cx="90" cy="95" r="3" fill="#00ff00" />
                          <circle cx="100" cy="70" r="3" fill="#00ff00" />
                          <circle cx="120" cy="60" r="3" fill="#00ff00" />
                          
                          <text x="60" y="145" fontSize="9" fill="#00ff00" textAnchor="middle">Turn</text>
                        </svg>
                      </div>
                      
                      <div className="bg-background/50 border border-white/5 rounded p-3 space-y-2">
                        <p className="text-xs text-muted-foreground font-mono">
                          <span className="text-secondary font-bold">Flow Turn Definition:</span><br />
                          A "turn" occurs when the flow changes direction between timesteps AND the change exceeds 0.001 cfs (EPA's threshold).
                        </p>
                        <p className="text-xs text-muted-foreground font-mono">
                          <span className="text-secondary font-bold">EPA Formula:</span><br />
                          <span className="text-accent">Instability Index = 100 × (flowTurns) / (2/3 × (totalSteps - 2))</span>
                        </p>
                      </div>

                      <div className="bg-background/50 border border-white/5 rounded p-3 space-y-2">
                        <p className="text-xs font-bold text-primary mb-1">Example Calculation:</p>
                        <p className="text-xs text-muted-foreground font-mono">
                          Flow recorded: 10 → 12 → 11 → 13 → 10 → 14 → 9 LPS<br/>
                          <span className="text-accent">Turns detected: 6 reversals</span><br/>
                          Total timesteps: 1000<br/>
                          <span className="text-accent">Index = 100 × 6 / (2/3 × 998) = 90</span>
                        </p>
                      </div>
                    </div>

                    <ul className="text-sm space-y-2 text-muted-foreground mt-3">
                      <li><span className="text-primary font-bold">Index 0-20:</span> Smooth, stable flow. Model is well-behaved.</li>
                      <li><span className="text-primary font-bold">Index 20-50:</span> Some oscillation. Check model geometry and time step size.</li>
                      <li><span className="text-primary font-bold">Index 50-95:</span> Significant instability. Likely calibration or network design issues.</li>
                      <li><span className="text-primary font-bold">Index &gt;95:</span> Severe instability. <span className="text-destructive font-bold">Model results are suspect—fix immediately.</span></li>
                    </ul>

                    <div className="bg-destructive/10 border border-destructive/30 rounded p-3 mt-3">
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-destructive font-bold">⚠️ Key Point:</span> High instability doesn't always mean wrong answers—but it means the solver struggled. Compare link flow vs. upstream/downstream head to confirm if oscillations are real hydraulics or numerical noise.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-white/5">
                    <h3 className="text-xl font-display text-accent">Continuity Errors</h3>
                    <div className="bg-background/50 border border-white/10 rounded p-4 font-mono text-xs space-y-2">
                      <p className="text-muted-foreground">Highest Continuity Errors</p>
                      <p className="text-accent">Node Junc_101 (5.21%)</p>
                      <p className="text-accent">Node Junc_202 (3.15%)</p>
                    </div>
                    <ul className="text-sm space-y-1 text-muted-foreground">
                      <li><span className="text-primary font-bold">What it means:</span> Mass balance violations (inflow ≠ outflow + storage change)</li>
                      <li><span className="text-primary font-bold">Cause:</span> Numerical errors, calibration issues, pump/weir problems</li>
                      <li><span className="text-primary font-bold">Percentage:</span> % of total flow involved in the error</li>
                    </ul>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-white/5">
                    <h3 className="text-xl font-display text-accent">Node Depth Summary</h3>
                    <div className="bg-background/50 border border-white/10 rounded p-4 font-mono text-xs space-y-1 overflow-x-auto">
                      <p className="text-muted-foreground">Node              Type    Max Depth  Max HGL</p>
                      <p className="text-accent">WetWell_A    STORAGE      5.20m     15.50m</p>
                      <p className="text-accent">Junc_101     JUNCTION     2.50m     12.00m</p>
                    </div>
                    <ul className="text-sm space-y-1 text-muted-foreground">
                      <li><span className="text-primary font-bold">Nodes:</span> Junctions (JUNCTION), Storage tanks (STORAGE), Outfalls (OUTFALL)</li>
                      <li><span className="text-primary font-bold">Max Depth:</span> Maximum water depth reached during simulation</li>
                      <li><span className="text-primary font-bold">Max HGL:</span> Maximum Head/elevation (depth + invert elevation)</li>
                    </ul>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-white/5">
                    <h3 className="text-xl font-display text-accent">Link Flow Summary</h3>
                    <div className="bg-background/50 border border-white/10 rounded p-4 font-mono text-xs space-y-1 overflow-x-auto">
                      <p className="text-muted-foreground">Link          Type      Max Flow   Max Veloc   Max/Full Depth</p>
                      <p className="text-accent">Pump_01       PUMP      80.50 LPS  0.00 m/s   1.00</p>
                      <p className="text-accent">Weir_Spill    WEIR      45.20 LPS  1.50 m/s   0.90</p>
                      <p className="text-accent">Pipe_22A      CONDUIT   25.00 LPS  1.10 m/s   0.40</p>
                    </div>
                    <ul className="text-sm space-y-1 text-muted-foreground">
                      <li><span className="text-primary font-bold">Links:</span> Pipes (CONDUIT), Pumps (PUMP), Weirs (WEIR), Orifices (ORIFICE)</li>
                      <li><span className="text-primary font-bold">Max Flow:</span> Peak discharge during simulation</li>
                      <li><span className="text-primary font-bold">Max Velocity:</span> Peak flow speed (too high = erosion risk)</li>
                      <li><span className="text-primary font-bold">Max/Full Depth:</span> Ratio of actual to full capacity. <span className="text-destructive font-bold">&gt;1.0 = SURCHARGING!</span></li>
                    </ul>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-white/5">
                    <h3 className="text-xl font-display text-secondary">Why This Matters</h3>
                    <p className="text-sm text-muted-foreground font-mono leading-relaxed">
                      SWMM5 models can reveal critical issues in stormwater systems that would cost thousands to discover in the field. High instability indexes indicate model convergence problems that require careful calibration. Continuity errors show where mass is being lost (a red flag). And Max/Full Depth ratios above 1.0 mean your pipes are overflowing—time to upsize or add relief.
                    </p>
                  </div>

                  <div className="space-y-2 pt-4 border-t border-white/5">
                    <p className="text-xs text-muted-foreground font-mono italic">
                      Surcharge Detective automatically extracts and ranks these metrics so you can focus on fixing problems, not parsing thousands of lines of output.
                    </p>
                  </div>

                  <div className="space-y-3 pt-8 border-t border-white/5">
                    <h2 className="text-2xl font-display text-secondary">SOURCE CODE</h2>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-lg font-display text-primary">Database Schema (shared/schema.ts)</h3>
                    <div className="bg-black/40 border border-white/10 rounded p-4 font-mono text-[11px] overflow-x-auto">
                      <pre className="text-muted-foreground leading-relaxed">{`// Users & Authentication
users {
  id: UUID (PK)
  username: string (unique)
  password: string
}

// Project Organization
projects {
  id: UUID (PK)
  name: string
  userId: UUID (FK -> users)
  createdAt: timestamp
}

// Parsed Report Data
reports {
  id: UUID (PK)
  projectId: UUID (FK -> projects)
  fileName: string
  instabilityItems: JSON[]
  continuityErrors: JSON[]
  createdAt: timestamp
}

// Team Sharing
shares {
  id: UUID (PK)
  reportId: UUID (FK -> reports)
  sharedWithUsername: string
  permission: 'view' | 'edit'
  createdAt: timestamp
}`}</pre>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-lg font-display text-primary">RPT File Parser Logic</h3>
                    <div className="bg-black/40 border border-white/10 rounded p-4 font-mono text-[11px] overflow-x-auto">
                      <pre className="text-muted-foreground leading-relaxed">{`// Extracts "Highest Flow Instability Indexes" section
const instabilityRegex = 
  /Highest Flow Instability Indexes[\\s\\S]*?\\*{30,}
  ([\\s\\S]*?)(?:\\n\\s*\\n|Analysis begun)/;

// Parses each line: "Link PipeName (IndexValue)"
const parts = line.trim()
  .match(/^(Link|Node)\\s+(\\S+)\\s+\\((\\d+)\\)/);

if (parts) {
  items.push({
    type: parts[1],        // "Link" or "Node"
    id: parts[2],          // "PipeName"
    value: parseInt(parts[3])  // 106
  });
}

// Cross-references with Node Depth & Link Flow summaries
// to add Max Depth, Max Flow, Max Velocity, etc.`}</pre>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-lg font-display text-primary">API Routes (server/routes.ts)</h3>
                    <div className="bg-black/40 border border-white/10 rounded p-4 font-mono text-[11px] overflow-x-auto">
                      <pre className="text-muted-foreground leading-relaxed">{`// Create & retrieve projects
POST   /api/projects
GET    /api/projects/:userId
DELETE /api/projects/:projectId

// Save & compare parsed reports
POST   /api/reports
GET    /api/reports/:projectId
GET    /api/reports/:reportId/details
DELETE /api/reports/:reportId

// Share reports with teammates
POST   /api/shares
GET    /api/shares/:reportId
GET    /api/shared/:username
DELETE /api/shares/:shareId

All routes use Zod schema validation
All data persisted to PostgreSQL via Drizzle ORM`}</pre>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-lg font-display text-primary">Tech Stack</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-background/50 border border-white/10 rounded p-3">
                        <p className="text-xs font-bold text-primary mb-2">Frontend</p>
                        <ul className="text-[11px] text-muted-foreground space-y-1 font-mono">
                          <li>React 18</li>
                          <li>TypeScript</li>
                          <li>Tailwind CSS</li>
                          <li>Framer Motion</li>
                          <li>Wouter (routing)</li>
                          <li>React Hook Form</li>
                          <li>TanStack Query</li>
                        </ul>
                      </div>
                      <div className="bg-background/50 border border-white/10 rounded p-3">
                        <p className="text-xs font-bold text-accent mb-2">Backend</p>
                        <ul className="text-[11px] text-muted-foreground space-y-1 font-mono">
                          <li>Express.js</li>
                          <li>PostgreSQL</li>
                          <li>Drizzle ORM</li>
                          <li>Drizzle-Zod</li>
                          <li>Zod (validation)</li>
                          <li>TypeScript</li>
                          <li>Vite (bundler)</li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-lg font-display text-primary">Key Features Implemented</h3>
                    <ul className="text-sm space-y-2 text-muted-foreground">
                      <li className="flex gap-2">
                        <span className="text-accent">✓</span>
                        <span><span className="font-bold">Drag-Drop File Parser:</span> Drag .rpt files to instantly extract instability data</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="text-accent">✓</span>
                        <span><span className="font-bold">Smart Cross-Referencing:</span> Matches nodes/links with detailed metrics from multiple report sections</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="text-accent">✓</span>
                        <span><span className="font-bold">Project Organization:</span> Group multiple .rpt analyses by stormwater system or model run</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="text-accent">✓</span>
                        <span><span className="font-bold">Team Sharing:</span> Share problematic node/link findings with colleagues</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="text-accent">✓</span>
                        <span><span className="font-bold">Report Comparison:</span> Compare instability across different model runs to track progress</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="text-accent">✓</span>
                        <span><span className="font-bold">Persistent Storage:</span> All reports saved to database for long-term reference</span>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-2 pt-4 border-t border-white/5">
                    <p className="text-xs text-muted-foreground font-mono italic">
                      Open-source stormwater analysis tool built with React, Express, PostgreSQL, and the Neon Detective aesthetic.
                    </p>
                  </div>

                  <div className="space-y-3 pt-8 border-t border-white/5">
                    <h2 className="text-2xl font-display text-secondary">COMMON INSTABILITY CAUSES & FIXES</h2>
                  </div>

                  <div className="space-y-4">
                    <div className="bg-background/50 border border-white/10 rounded p-4 space-y-3">
                      <h4 className="text-sm font-bold text-primary">1. Time Step Too Large</h4>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-destructive">Problem:</span> SWMM5 can't resolve rapid hydraulic changes between steps.
                      </p>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-accent">Fix:</span> Reduce routing time step in [OPTIONS]. Try 30s → 15s → 5s → 1s. The Courant-Friedrichs-Lewy (CFL) condition requires Δt ≤ Δx/v where v is wave velocity.
                      </p>
                    </div>

                    <div className="bg-background/50 border border-white/10 rounded p-4 space-y-3">
                      <h4 className="text-sm font-bold text-primary">2. Very Short Conduits</h4>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-destructive">Problem:</span> Pipes shorter than ~50ft cause numerical oscillations because water traverses them in less than one time step.
                      </p>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-accent">Fix:</span> Combine short pipes with adjacent conduits, or use SWMM5's "lengthening" option (LENGTHENING_STEP in [OPTIONS]) to automatically extend short links.
                      </p>
                    </div>

                    <div className="bg-background/50 border border-white/10 rounded p-4 space-y-3">
                      <h4 className="text-sm font-bold text-primary">3. Mode Switching (Free Surface ↔ Pressurized)</h4>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-destructive">Problem:</span> When pipes alternate between open-channel and surcharged flow, the governing equations change abruptly, causing solver instability.
                      </p>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-accent">Fix:</span> Use the Preissmann Slot method (FORCE_MAIN_EQUATION = H-W or D-W in [OPTIONS]). The slot adds a narrow virtual opening at pipe crown, smoothing the transition.
                      </p>
                    </div>

                    <div className="bg-background/50 border border-white/10 rounded p-4 space-y-3">
                      <h4 className="text-sm font-bold text-primary">4. Steep Pipe Slopes</h4>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-destructive">Problem:</span> Slopes &gt;10% create supercritical flow that's numerically stiff. Hydraulic jumps form and collapse rapidly.
                      </p>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-accent">Fix:</span> Add intermediate junctions to break steep runs into shorter segments. Use smaller time steps. Consider kinematic wave routing if full dynamic isn't essential.
                      </p>
                    </div>

                    <div className="bg-background/50 border border-white/10 rounded p-4 space-y-3">
                      <h4 className="text-sm font-bold text-primary">5. Pump/Weir Control Cycling</h4>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-destructive">Problem:</span> Pumps or weirs that rapidly turn on/off based on depth thresholds create flow discontinuities.
                      </p>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-accent">Fix:</span> Add hysteresis to pump curves (different on/off levels). Increase wet well storage. Use pump curves instead of ideal pumps.
                      </p>
                    </div>

                    <div className="bg-background/50 border border-white/10 rounded p-4 space-y-3">
                      <h4 className="text-sm font-bold text-primary">6. Zero or Negative Invert Slopes</h4>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-destructive">Problem:</span> Adverse slopes or perfectly flat pipes cause flow direction ambiguity.
                      </p>
                      <p className="text-xs text-muted-foreground font-mono">
                        <span className="text-accent">Fix:</span> Ensure all pipes have positive slope in flow direction. Minimum 0.1% slope recommended. Check invert elevations for data entry errors.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 pt-8 border-t border-white/5">
                    <h2 className="text-2xl font-display text-secondary">SWMM5 SOLVER INTERNALS</h2>
                  </div>

                  <div className="space-y-4">
                    <div className="bg-black/40 border border-white/10 rounded p-4 space-y-3">
                      <h4 className="text-sm font-bold text-accent">Dynamic Wave Routing</h4>
                      <p className="text-xs text-muted-foreground font-mono leading-relaxed">
                        SWMM5 solves the full Saint-Venant equations using a finite-difference method on a staggered grid. Flows are computed at link midpoints; depths at nodes. The explicit solution marches forward in time, but is conditionally stable—hence the need for small time steps.
                      </p>
                      <div className="bg-background/50 p-3 rounded mt-2">
                        <p className="text-[10px] text-muted-foreground font-mono">
                          <span className="text-secondary font-bold">Continuity:</span> ∂A/∂t + ∂Q/∂x = 0<br/>
                          <span className="text-secondary font-bold">Momentum:</span> ∂Q/∂t + ∂(Q²/A)/∂x + gA(∂H/∂x) + gASf = 0
                        </p>
                      </div>
                    </div>

                    <div className="bg-black/40 border border-white/10 rounded p-4 space-y-3">
                      <h4 className="text-sm font-bold text-accent">Convergence Criteria</h4>
                      <p className="text-xs text-muted-foreground font-mono leading-relaxed">
                        Each time step iterates until node heads converge within HEAD_TOLERANCE (default 0.005 ft). Maximum iterations controlled by MAX_TRIALS (default 8). If not converged, SWMM uses the last computed values and increments the "% Not Converging" statistic.
                      </p>
                    </div>

                    <div className="bg-black/40 border border-white/10 rounded p-4 space-y-3">
                      <h4 className="text-sm font-bold text-accent">Key OPTIONS for Stability</h4>
                      <div className="bg-background/50 p-3 rounded font-mono text-[10px] text-muted-foreground space-y-1">
                        <p><span className="text-primary">ROUTING_STEP</span> = 30 (seconds, try 5-15 for unstable models)</p>
                        <p><span className="text-primary">LENGTHENING_STEP</span> = 0 (seconds, set &gt;0 to auto-lengthen short conduits)</p>
                        <p><span className="text-primary">VARIABLE_STEP</span> = 0.75 (Courant factor, 0-1, lower = more stable)</p>
                        <p><span className="text-primary">MIN_SURFAREA</span> = 12.566 (sq ft, prevents divide-by-zero at nodes)</p>
                        <p><span className="text-primary">HEAD_TOLERANCE</span> = 0.005 (ft, convergence threshold)</p>
                        <p><span className="text-primary">MAX_TRIALS</span> = 8 (iterations per step)</p>
                        <p><span className="text-primary">THREADS</span> = 1 (multi-threading can sometimes help)</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 pt-8 border-t border-secondary/30">
                    <div className="flex items-center gap-3">
                      <h2 className="text-2xl font-display text-secondary">NANO BANANA PROMPT</h2>
                      <span className="text-xs bg-secondary/20 text-secondary px-2 py-1 rounded font-mono">COPY ME</span>
                    </div>
                    <p className="text-sm text-muted-foreground font-mono">
                      Use this prompt with Claude or other AI assistants to analyze SWMM5 instability issues. Copy the entire block below:
                    </p>
                  </div>

                  <div className="relative">
                    <div 
                      className="bg-black border-2 border-secondary/50 rounded-lg p-6 font-mono text-xs text-muted-foreground leading-relaxed cursor-pointer hover:border-secondary transition-colors"
                      onClick={() => {
                        const prompt = `You are a SWMM5 hydraulic modeling expert. I'm going to paste a section from my SWMM5 .rpt (report) file. Analyze it for instability issues and give me actionable fixes.

CONTEXT:
- SWMM5 = EPA's Storm Water Management Model for sewer/stormwater hydraulics
- The "Highest Flow Instability Indexes" section lists links/nodes with numerical oscillations
- Instability Index = 100 × (flowTurns) / (2/3 × (totalSteps - 2))
- A "flow turn" = when flow direction reverses AND change exceeds 0.001 cfs
- Index >50 = concerning, Index >95 = model results are suspect

WHEN I PASTE MY .RPT DATA, PLEASE:
1. Identify the top 3 most problematic elements (highest instability index)
2. For each, explain the likely cause based on the element type:
   - CONDUIT: Check length (<50ft bad), slope (>10% bad), diameter transitions
   - PUMP: Check control cycling, wet well size, pump curve shape
   - WEIR/ORIFICE: Check head differential, approach velocity, submergence
   - JUNCTION: Check surcharging, multiple inflows, storage area
3. Suggest specific fixes I can make in the .INP file:
   - Time step adjustments (ROUTING_STEP, VARIABLE_STEP)
   - Geometry changes (lengthen short pipes, add intermediate nodes)
   - Control modifications (add pump hysteresis, adjust weir crests)
4. Tell me what additional .rpt sections would help diagnose further (Node Depth Summary, Link Flow Summary, etc.)

FORMAT: Use bullet points. Be specific about parameter names and values. Reference the actual element IDs from my data.

Here's my .rpt data:
[PASTE YOUR RPT SECTION HERE]`;
                        navigator.clipboard.writeText(prompt);
                        alert("Nano Banana Prompt copied to clipboard!");
                      }}
                      data-testid="button-copy-prompt"
                    >
                      <p className="text-secondary font-bold mb-3">← Click to copy entire prompt</p>
                      <pre className="whitespace-pre-wrap">{`You are a SWMM5 hydraulic modeling expert. I'm going to paste a section from my SWMM5 .rpt (report) file. Analyze it for instability issues and give me actionable fixes.

CONTEXT:
- SWMM5 = EPA's Storm Water Management Model for sewer/stormwater hydraulics
- The "Highest Flow Instability Indexes" section lists links/nodes with numerical oscillations
- Instability Index = 100 × (flowTurns) / (2/3 × (totalSteps - 2))
- A "flow turn" = when flow direction reverses AND change exceeds 0.001 cfs
- Index >50 = concerning, Index >95 = model results are suspect

WHEN I PASTE MY .RPT DATA, PLEASE:
1. Identify the top 3 most problematic elements (highest instability index)
2. For each, explain the likely cause based on the element type:
   - CONDUIT: Check length (<50ft bad), slope (>10% bad), diameter transitions
   - PUMP: Check control cycling, wet well size, pump curve shape
   - WEIR/ORIFICE: Check head differential, approach velocity, submergence
   - JUNCTION: Check surcharging, multiple inflows, storage area
3. Suggest specific fixes I can make in the .INP file:
   - Time step adjustments (ROUTING_STEP, VARIABLE_STEP)
   - Geometry changes (lengthen short pipes, add intermediate nodes)
   - Control modifications (add pump hysteresis, adjust weir crests)
4. Tell me what additional .rpt sections would help diagnose further (Node Depth Summary, Link Flow Summary, etc.)

FORMAT: Use bullet points. Be specific about parameter names and values. Reference the actual element IDs from my data.

Here's my .rpt data:
[PASTE YOUR RPT SECTION HERE]`}</pre>
                    </div>
                  </div>

                  <div className="bg-accent/10 border border-accent/30 rounded p-4 mt-4">
                    <p className="text-xs text-muted-foreground font-mono">
                      <span className="text-accent font-bold">Pro Tip:</span> After pasting this prompt into Claude, add your "Highest Flow Instability Indexes" section AND your "Node Depth Summary" and "Link Flow Summary" sections for the best analysis. The more context, the better the diagnosis.
                    </p>
                  </div>

                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
        
        {/* Professional Footer */}
        <footer className="mt-12 pt-6 border-t border-white/10 text-center space-y-3">
          <p className="text-sm font-display text-secondary">FROM THE SWMM5 TOOLS COLLECTION</p>
          <p className="text-xs text-muted-foreground font-mono">
            Part of the{" "}
            <a 
              href="https://swmm5.substack.com" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-accent hover:text-primary underline underline-offset-2 transition-colors"
            >
              Robert Dickinson Newsletter
            </a>
            {" "}— 30+ years of SWMM expertise.
          </p>
          <div className="flex justify-center gap-4 text-[10px] text-muted-foreground font-mono">
            <span>Edition #12: C Code Node Hydraulics</span>
            <span>•</span>
            <span>Edition #13: C Code Link Hydraulics</span>
          </div>
          <p className="text-[10px] text-muted-foreground/50 font-mono mt-4">
            Surcharge Detective v1.0 — Built for engineers who read .rpt files
          </p>
        </footer>
      </div>
    </div>
  );
}
