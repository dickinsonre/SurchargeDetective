import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { AlertCircle, Upload, FileWarning, Play } from "lucide-react";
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

interface InstabilityItem {
  id: string;
  value: number;
  type: "Node" | "Link";
  additionalData?: Record<string, string>;
}

interface ParseResult {
  items: InstabilityItem[];
  source: "instability" | "surcharge";
}

export default function SurchargeDetective() {
  const [results, setResults] = useState<ParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const parseRPT = (text: string): ParseResult | null => {
    // Strategy 1: Look for "Highest Flow Instability Indexes"
    // Format:
    //   ********************************
    //   Highest Flow Instability Indexes
    //   ********************************
    //   Link 73309 (16)
    //   Node 82309 (12)
    
    const instabilityRegex = /Highest Flow Instability Indexes[\s\S]*?\*{30,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
    const match = text.match(instabilityRegex);

    if (match && match[1]) {
      const lines = match[1].trim().split("\n");
      const items: InstabilityItem[] = [];
      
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

      // Now find additional data for these items
      // Look for Node Depth Summary
      const nodeDepthRegex = /Node Depth Summary[\s\S]*?\-{30,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
      const nodeDepthMatch = text.match(nodeDepthRegex);
      
      if (nodeDepthMatch && nodeDepthMatch[1]) {
        const nodeDepthLines = nodeDepthMatch[1].trim().split("\n");
        // Map of Node ID -> { maxDepth, maxHGL }
        const nodeData = new Map<string, { maxDepth: string; maxHGL: string }>();
        
        // Format is usually: Node Type AvgDepth MaxDepth MaxHGL ...
        // But columns can vary, so we'll do a loose match on the ID
        for (const line of nodeDepthLines) {
           const cols = line.trim().split(/\s+/);
           if (cols.length > 5) {
             const id = cols[0];
             // Assuming standard columns: ID Type AvgDepth MaxDepth MaxHGL
             // ID is index 0, MaxDepth is index 3, MaxHGL is index 4
             // This is fragile but fits the scope of "Surcharge Detective"
             nodeData.set(id, { maxDepth: cols[3], maxHGL: cols[4] });
           }
        }

        // Enrich items
        items.forEach(item => {
          if (item.type === "Node") {
             const data = nodeData.get(item.id);
             if (data) {
               item.additionalData = { ...item.additionalData, "Max Depth": data.maxDepth, "Max HGL": data.maxHGL };
             }
          }
        });
      }

      // Look for Link Flow Summary
      const linkFlowRegex = /Link Flow Summary[\s\S]*?\-{30,}([\s\S]*?)(?:\n\s*\n|Analysis begun)/;
      const linkFlowMatch = text.match(linkFlowRegex);

      if (linkFlowMatch && linkFlowMatch[1]) {
        const linkFlowLines = linkFlowMatch[1].trim().split("\n");
        const linkData = new Map<string, { maxFlow: string; maxVeloc: string; maxFullDepth: string }>();
        
        for (const line of linkFlowLines) {
          const cols = line.trim().split(/\s+/);
          if (cols.length > 6) {
            const id = cols[0];
            // Assuming standard columns: ID Type MaxFlow Time MaxVeloc MaxFullFlow MaxFullDepth
            // ID=0, MaxFlow=2, MaxVeloc=5, MaxFullDepth=7 (sometimes)
            // Let's try to be safer by just grabbing by index
            linkData.set(id, { maxFlow: cols[2], maxVeloc: cols[5], maxFullDepth: cols[7] || "N/A" });
          }
        }

        items.forEach(item => {
          if (item.type === "Link") {
            const data = linkData.get(item.id);
            if (data) {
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


      if (items.length > 0) {
        return { items, source: "instability" };
      }
    }
    
    return null;
  };

  const loadDemo = () => {
    setError(null);
    setFileName("demo-model-bad.rpt");
    // Fake a larger file content for the demo to show the parsing
    const demoText = `
  ********************************
  Highest Flow Instability Indexes
  ********************************
  Link 73309 (106)
  Node 82309 (82)
  Link Pipe_22A (45)
  Node Junc_11 (33)
  Link Culvert_B (12)

  ******************
  Node Depth Summary
  ******************
  ---------------------------------------------------------------------------------
                                 Average  Maximum  Maximum  Time of Max    Reported
                                   Depth    Depth      HGL   Occurrence   Max Depth
  Node                 Type       Meters   Meters   Meters  days hr:min      Meters
  ---------------------------------------------------------------------------------
  82309                JUNCTION     0.23     1.50    12.50     0  12:30        1.50
  Junc_11              JUNCTION     0.50     2.10    15.20     0  13:00        2.10
  
  *****************
  Link Flow Summary
  *****************
  -----------------------------------------------------------------------------
                                 Maximum  Time of Max   Maximum    Max/    Max/
                                  |Flow|   Occurrence  |Veloc|    Full    Full
  Link                 Type          LPS  days hr:min     m/sec    Flow   Depth
  -----------------------------------------------------------------------------
  73309                CONDUIT     50.20     0  12:45      1.25    0.85    0.90
  Pipe_22A             CONDUIT     120.5     0  13:10      2.50    1.10    1.00
  Culvert_B            CONDUIT     25.00     0  10:00      0.80    0.50    0.60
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
        setError("I couldn't find any 'Highest Flow Instability Indexes' in this file. Maybe your model is actually... perfect? (Doubt it).");
      }
    };
    reader.onerror = () => {
      setError("Failed to read the file. Even the browser gave up on this one.");
    };
    reader.readAsText(file);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept: { 'text/plain': ['.rpt'] }, multiple: false });

  return (
    <div className="min-h-screen bg-background text-foreground p-4 md:p-8 flex flex-col items-center justify-center relative overflow-hidden">
      {/* Background decorative elements */}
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

        <AnimatePresence mode="wait">
          {!results ? (
            <motion.div
              key="dropzone"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.3 }}
              className="space-y-4"
            >
              <div
                {...getRootProps()}
                className={`
                  border-4 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all duration-300
                  flex flex-col items-center justify-center gap-4 group
                  ${isDragActive 
                    ? "border-primary bg-primary/10 scale-105 shadow-[0_0_30px_rgba(255,0,255,0.3)]" 
                    : "border-muted hover:border-accent hover:bg-accent/5"
                  }
                `}
              >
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
                <button 
                  onClick={loadDemo}
                  className="text-xs font-mono text-muted-foreground hover:text-accent underline decoration-dashed underline-offset-4 transition-colors flex items-center justify-center gap-2 mx-auto"
                >
                  <Play className="w-3 h-3" /> No file? Run a demo scan
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-8"
            >
              <Card className="bg-card border-primary/50 overflow-hidden relative neon-shadow">
                 <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary via-accent to-secondary"></div>
                <CardContent className="p-8 text-center space-y-6">
                  <div className="flex items-center justify-center gap-3 text-primary">
                    <FileWarning className="w-12 h-12 animate-pulse" />
                    <h2 className="text-4xl font-display">THE USUAL SUSPECTS</h2>
                  </div>
                  
                  <p className="text-lg font-mono">
                    We found <span className="text-accent font-bold">{results.items.length}</span> elements causing trouble in <span className="italic text-muted-foreground">{fileName}</span>.
                    <br/>
                    <span className="text-sm text-muted-foreground opacity-80">(Sorted by flow instability index)</span>
                  </p>

                  <div className="grid gap-4 md:grid-cols-1 text-left mt-6">
                    {results.items.map((item, index) => (
                      <motion.div 
                        key={item.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.1 }}
                        className="bg-background/50 border border-white/10 rounded-lg overflow-hidden hover:border-accent/50 transition-colors group"
                      >
                        {/* Header Row */}
                        <div className="p-4 flex items-center justify-between bg-black/20">
                            <div className="flex items-center gap-4">
                              <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center font-display text-lg text-muted-foreground group-hover:bg-accent group-hover:text-background transition-colors">
                                {index + 1}
                              </div>
                              <div>
                                <span className="text-xs font-mono uppercase text-muted-foreground tracking-widest">{item.type}</span>
                                <div className="text-xl font-bold font-mono">{item.id}</div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-2xl font-display text-primary group-hover:text-accent transition-colors neon-text">
                                {item.value}
                              </div>
                              <div className="text-xs font-mono text-muted-foreground">Instability Index</div>
                            </div>
                        </div>

                        {/* Additional Data Table */}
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
                  </div>

                  <div className="mt-8 p-6 bg-destructive/10 border border-destructive/30 rounded-lg animate-in zoom-in-95 duration-500">
                    <p className="text-lg font-mono text-destructive-foreground font-bold">
                      "You probably undersized these pipes, or your timestep is too high. Fix it here."
                    </p>
                  </div>

                  <Button 
                    onClick={() => setResults(null)} 
                    variant="outline" 
                    className="mt-4 border-muted hover:border-primary hover:text-primary hover:bg-primary/10 font-mono"
                  >
                    ANALYZE ANOTHER MESS
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Alert variant="destructive" className="bg-destructive/10 border-destructive/50 text-destructive-foreground">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle className="font-display tracking-wide">ERROR</AlertTitle>
              <AlertDescription className="font-mono">
                {error}
              </AlertDescription>
            </Alert>
          </motion.div>
        )}
      </div>
    </div>
  );
}
