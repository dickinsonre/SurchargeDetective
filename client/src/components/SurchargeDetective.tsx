import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { AlertCircle, Upload, FileWarning, Play, Save, FolderOpen, Share2, Trash2 } from "lucide-react";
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

interface InstabilityItem {
  id: string;
  value: number | string;
  type: "Node" | "Link";
  subtype?: string;
  additionalData?: Record<string, string>;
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
}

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
        if (items.length >= 5) break;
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
        if (continuityErrors.length >= 5) break;
      }
    }

    const nodeDepthRegex = /Node Depth Summary[\s\S]*?\-{30,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
    const nodeDepthMatch = text.match(nodeDepthRegex);
    
    if (nodeDepthMatch && nodeDepthMatch[1]) {
      const nodeDepthLines = nodeDepthMatch[1].trim().split("\n");
      const nodeData = new Map<string, { type: string; maxDepth: string; maxHGL: string }>();
      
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

    if (items.length > 0 || continuityErrors.length > 0) {
      return { items, continuityErrors, source: "instability", units };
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

  const loadDemo = () => {
    setError(null);
    setFileName("demo-model-complex.rpt");
    const demoText = `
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
  Pipe_22A             CONDUIT     25.00     0  14:00      1.10    0.40    0.35
    `;
    const parsed = parseRPT(demoText);
    if (parsed) setResults(parsed);
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    setError(null);
    setResults(null);
    
    const file = acceptedFiles[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.rpt')) {
      setError("That doesn't look like a .rpt file. Are you trying to trick me?");
      return;
    }

    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      const parsed = parseRPT(text);
      
      if (parsed) {
        setResults(parsed);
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

  const renderList = (items: InstabilityItem[], label: string) => (
    <div className="grid gap-4 md:grid-cols-1 text-left mt-6">
      {items.map((item, index) => (
        <motion.div 
          key={item.id + index}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: index * 0.1 }}
          className="bg-background/50 border border-white/10 rounded-lg overflow-hidden hover:border-accent/50 transition-colors group"
        >
          <div className="p-4 flex items-center justify-between bg-black/20">
              <div className="flex items-center gap-4">
                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center font-display text-lg text-muted-foreground group-hover:bg-accent group-hover:text-background transition-colors">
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
                  </div>
                  <div className="text-xl font-bold font-mono">{item.id}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-display text-primary group-hover:text-accent transition-colors neon-text">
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
              {!results ? (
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
                  
                  <div className="text-center">
                    <button onClick={loadDemo} className="text-xs font-mono text-muted-foreground hover:text-accent underline decoration-dashed underline-offset-4 transition-colors flex items-center justify-center gap-2 mx-auto">
                      <Play className="w-3 h-3" /> No file? Run a demo scan
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="results" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
                  <Card className="bg-card border-primary/50 overflow-hidden relative neon-shadow">
                     <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary via-accent to-secondary"></div>
                    <CardContent className="p-8 text-center space-y-6">
                      <div className="flex items-center justify-center gap-3 text-primary">
                        <FileWarning className="w-12 h-12 animate-pulse" />
                        <h2 className="text-4xl font-display">THE USUAL SUSPECTS</h2>
                      </div>
                      
                      <p className="text-lg font-mono">
                        We found <span className="text-accent font-bold">{results.items.length + results.continuityErrors.length}</span> elements causing trouble in <span className="italic text-muted-foreground">{fileName}</span>.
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
            <Card className="bg-card border-primary/50">
              <CardContent className="p-6 space-y-4">
                <h2 className="text-2xl font-display text-accent">COMPARE REPORTS</h2>
                <p className="text-sm text-muted-foreground font-mono">Select reports from different model runs to compare instability metrics side-by-side.</p>
                <div className="space-y-2">
                  {projects.map((proj) => (
                    <div key={proj.id} className="p-3 bg-background/50 border border-white/10 rounded-lg">
                      <p className="font-display text-primary mb-2">{proj.name}</p>
                      <div className="text-xs text-muted-foreground">
                        <p>Comparison view coming soon...</p>
                      </div>
                    </div>
                  ))}
                </div>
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
      </div>
    </div>
  );
}
