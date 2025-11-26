import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertProjectSchema, insertReportSchema, insertShareSchema } from "@shared/schema";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Projects
  app.post("/api/projects", async (req, res) => {
    try {
      const data = insertProjectSchema.parse(req.body);
      const project = await storage.createProject(data);
      res.json(project);
    } catch (error) {
      res.status(400).json({ message: "Invalid project data" });
    }
  });

  app.get("/api/projects/:userId", async (req, res) => {
    try {
      const projects = await storage.getUserProjects(req.params.userId);
      res.json(projects);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch projects" });
    }
  });

  app.get("/api/projects/:projectId/details", async (req, res) => {
    try {
      const project = await storage.getProject(req.params.projectId);
      if (!project) return res.status(404).json({ message: "Project not found" });
      res.json(project);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch project" });
    }
  });

  app.delete("/api/projects/:projectId", async (req, res) => {
    try {
      await storage.deleteProject(req.params.projectId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ message: "Failed to delete project" });
    }
  });

  // Reports
  app.post("/api/reports", async (req, res) => {
    try {
      const data = insertReportSchema.parse(req.body);
      const report = await storage.createReport(data);
      res.json(report);
    } catch (error) {
      res.status(400).json({ message: "Invalid report data" });
    }
  });

  app.get("/api/reports/:projectId", async (req, res) => {
    try {
      const reports = await storage.getProjectReports(req.params.projectId);
      res.json(reports);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch reports" });
    }
  });

  app.get("/api/reports/:reportId/details", async (req, res) => {
    try {
      const report = await storage.getReport(req.params.reportId);
      if (!report) return res.status(404).json({ message: "Report not found" });
      res.json(report);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch report" });
    }
  });

  app.delete("/api/reports/:reportId", async (req, res) => {
    try {
      await storage.deleteReport(req.params.reportId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ message: "Failed to delete report" });
    }
  });

  // Shares
  app.post("/api/shares", async (req, res) => {
    try {
      const data = insertShareSchema.parse(req.body);
      const share = await storage.shareReport(data);
      res.json(share);
    } catch (error) {
      res.status(400).json({ message: "Invalid share data" });
    }
  });

  app.get("/api/shares/:reportId", async (req, res) => {
    try {
      const shares = await storage.getReportShares(req.params.reportId);
      res.json(shares);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch shares" });
    }
  });

  app.get("/api/shared/:username", async (req, res) => {
    try {
      const reports = await storage.getSharedReportsForUser(req.params.username);
      res.json(reports);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch shared reports" });
    }
  });

  app.delete("/api/shares/:shareId", async (req, res) => {
    try {
      await storage.deleteShare(req.params.shareId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ message: "Failed to delete share" });
    }
  });

  return httpServer;
}
