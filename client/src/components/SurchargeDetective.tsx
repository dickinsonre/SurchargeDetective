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

    if (linkFlowMatch && linkFlowMatch[1]) {
      const linkFlowLines = linkFlowMatch[1].trim().split("\n");
      const linkData = new Map<string, { type: string; maxFlow: string; maxVeloc: string; maxFullDepth: string }>();
      
      for (const line of linkFlowLines) {
        const cols = line.trim().split(/\s+/);
        if (cols.length > 6) {
          const id = cols[0];
          linkData.set(id, { 
            type: cols[1], 
            maxFlow: cols[2], 
            maxVeloc: cols[5], 
            maxFullDepth: cols[7] || "N/A" 
          });
        }
      }

      items.forEach(item => {
        if (item.type === "Link") {
          const data = linkData.get(item.id);
          if (data) {
            item.subtype = data.type;
            item.additionalData = { 
              ...item.additionalData, 
              "Max Flow": data.maxFlow, 
              "Max Veloc": data.maxVeloc,
              "Max/Full Depth": data.maxFullDepth
            };
          }
        }
      });
    }

    if (items.length > 0 || continuityErrors.length > 0) {
      return { items, continuityErrors, source: "instability" };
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
          <TabsList className="grid w-full grid-cols-3 bg-black/20">
            <TabsTrigger value="analyze" className="font-display tracking-wide">ANALYZE</TabsTrigger>
            <TabsTrigger value="projects" className="font-display tracking-wide">PROJECTS</TabsTrigger>
            <TabsTrigger value="compare" className="font-display tracking-wide">COMPARE</TabsTrigger>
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
                          "You probably undersized these pipes, or your timestep is too high. Fix it here."
                        </p>
                      </div>

                      <div className="flex gap-3 justify-center flex-wrap mt-4">
                        <Button onClick={() => setResults(null)} variant="outline" className="border-muted hover:border-primary hover:text-primary hover:bg-primary/10 font-mono">
                          ANALYZE ANOTHER MESS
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
        </Tabs>
      </div>
    </div>
  );
}
