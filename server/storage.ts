import { type User, type InsertUser, type Project, type InsertProject, type Report, type InsertReport, type Share, type InsertShare } from "@shared/schema";
import { randomUUID } from "crypto";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@shared/schema";

export interface IStorage {
  // User methods
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  // Project methods
  createProject(project: InsertProject): Promise<Project>;
  getProject(id: string): Promise<Project | undefined>;
  getUserProjects(userId: string): Promise<Project[]>;
  deleteProject(id: string): Promise<void>;

  // Report methods
  createReport(report: InsertReport): Promise<Report>;
  getReport(id: string): Promise<Report | undefined>;
  getProjectReports(projectId: string): Promise<Report[]>;
  deleteReport(id: string): Promise<void>;
  
  // Share methods
  shareReport(share: InsertShare): Promise<Share>;
  getReportShares(reportId: string): Promise<Share[]>;
  getSharedReportsForUser(username: string): Promise<Report[]>;
  deleteShare(id: string): Promise<void>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private projects: Map<string, Project>;
  private reports: Map<string, Report>;
  private shares: Map<string, Share>;

  constructor() {
    this.users = new Map();
    this.projects = new Map();
    this.reports = new Map();
    this.shares = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find((user) => user.username === username);
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async createProject(project: InsertProject): Promise<Project> {
    const id = randomUUID();
    const newProject: Project = { ...project, id, createdAt: new Date() };
    this.projects.set(id, newProject);
    return newProject;
  }

  async getProject(id: string): Promise<Project | undefined> {
    return this.projects.get(id);
  }

  async getUserProjects(userId: string): Promise<Project[]> {
    return Array.from(this.projects.values()).filter((p) => p.userId === userId);
  }

  async deleteProject(id: string): Promise<void> {
    this.projects.delete(id);
    // Also delete associated reports and shares
    Array.from(this.reports.values())
      .filter((r) => r.projectId === id)
      .forEach((r) => this.reports.delete(r.id));
  }

  async createReport(report: InsertReport): Promise<Report> {
    const id = randomUUID();
    const newReport: Report = { ...report, id, createdAt: new Date() };
    this.reports.set(id, newReport);
    return newReport;
  }

  async getReport(id: string): Promise<Report | undefined> {
    return this.reports.get(id);
  }

  async getProjectReports(projectId: string): Promise<Report[]> {
    return Array.from(this.reports.values()).filter((r) => r.projectId === projectId);
  }

  async deleteReport(id: string): Promise<void> {
    this.reports.delete(id);
    // Also delete associated shares
    Array.from(this.shares.values())
      .filter((s) => s.reportId === id)
      .forEach((s) => this.shares.delete(s.id));
  }

  async shareReport(share: InsertShare): Promise<Share> {
    const id = randomUUID();
    const newShare: Share = { ...share, id, createdAt: new Date() };
    this.shares.set(id, newShare);
    return newShare;
  }

  async getReportShares(reportId: string): Promise<Share[]> {
    return Array.from(this.shares.values()).filter((s) => s.reportId === reportId);
  }

  async getSharedReportsForUser(username: string): Promise<Report[]> {
    const shares = Array.from(this.shares.values()).filter((s) => s.sharedWithUsername === username);
    return shares.map((s) => this.reports.get(s.reportId)).filter((r) => r !== undefined) as Report[];
  }

  async deleteShare(id: string): Promise<void> {
    this.shares.delete(id);
  }
}

export const storage = new MemStorage();
