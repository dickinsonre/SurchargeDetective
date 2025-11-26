import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { AlertCircle, Upload, FileWarning, Play } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface InstabilityItem {
  id: string;
  value: number;
  type: "Node" | "Link";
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
            value: parseInt(parts[3], 10)
          });
        }
        if (items.length >= 5) break;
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
    const demoText = `
  ********************************
  Highest Flow Instability Indexes
  ********************************
  Link 73309 (106)
  Node 82309 (82)
  Link Pipe_22A (45)
  Node Junc_11 (33)
  Link Culvert_B (12)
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
                        className="bg-background/50 border border-white/10 p-4 rounded-lg flex items-center justify-between hover:border-accent/50 transition-colors group"
                      >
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
