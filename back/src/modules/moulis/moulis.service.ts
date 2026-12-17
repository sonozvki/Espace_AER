import { getCurrentYear } from "@/modules/school-year/school-year.service";
import type { BuildArtifact, GroupSummary, GroupDetail, CodingStyleInfraction, TestSuite, BuildTrend, TriggerParams } from "./moulis.types";

const JENKINS_URL = process.env["JENKINS_URL"] ?? "https://jenkins.epitest.eu";
const JENKINS_USER = process.env["JENKINS_USER"] ?? "";
const JENKINS_TOKEN = process.env["JENKINS_TOKEN"] ?? "";
const JENKINS_INSTANCE = process.env["JENKINS_INSTANCE"] ?? "NCE-2-1";

const AUTH = Buffer.from(`${JENKINS_USER}:${JENKINS_TOKEN}`).toString("base64");

async function jGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${JENKINS_URL}${path}`, {
      headers: { Authorization: `Basic ${AUTH}` },
      redirect: "follow",
    });
    if (!res.ok) return null;
    return res.json() as Promise<T>;
  } catch {
    return null;
  }
}

async function jGetText(path: string): Promise<string | null> {
  try {
    const res = await fetch(`${JENKINS_URL}${path}`, {
      headers: { Authorization: `Basic ${AUTH}` },
      redirect: "follow",
    });
    if (!res.ok) return null;
    return res.text();
  } catch {
    return null;
  }
}

async function getCrumb(): Promise<Record<string, string>> {
  try {
    const res = await fetch(`${JENKINS_URL}/crumbIssuer/api/json`, {
      headers: { Authorization: `Basic ${AUTH}` },
      redirect: "follow",
    });
    if (!res.ok) return {};
    const data = await res.json() as { crumb: string; crumbRequestField: string };
    const headers: Record<string, string> = { [data.crumbRequestField]: data.crumb };
    // Réinjecter le cookie de session Jenkins si présent (crumb est bound à la session)
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      const sessionCookie = setCookie.split(";")[0];
      if (sessionCookie) headers["Cookie"] = sessionCookie;
    }
    return headers;
  } catch {
    return {};
  }
}

function jobPath(...segments: string[]): string {
  return segments.map((s) => `/job/${encodeURIComponent(s)}`).join("");
}

function parseMembers(group: string): string[] {
  return group.split("_");
}

type ResolvedPath = { yearPath: string; instancePath: string; triggerJobName: string | null };
const resolvedPathCache = new Map<string, ResolvedPath>();

async function resolveInstancePath(module: string, project: string): Promise<ResolvedPath | null> {
  const currentYear = await getCurrentYear();
  const cacheKey = `${currentYear}/${module}/${project}`;
  const cached = resolvedPathCache.get(cacheKey);
  if (cached) return cached;

  const year = String(currentYear);
  const yearPath = jobPath(module, project, year);

  // Fast path: expected instance exists directly
  const directCheck = await jGet<{ jobs: unknown[] }>(
    `${yearPath}${jobPath(JENKINS_INSTANCE)}/api/json?tree=jobs[name]`
  );
  if (directCheck) {
    const result: ResolvedPath = {
      yearPath,
      instancePath: `${yearPath}${jobPath(JENKINS_INSTANCE)}`,
      triggerJobName: `${JENKINS_INSTANCE}-jobs`,
    };
    resolvedPathCache.set(cacheKey, result);
    return result;
  }

  // Discovery: list all sub-folders under module/project/year
  const yearData = await jGet<{ jobs: { name: string }[] }>(
    `${yearPath}/api/json?tree=jobs[name]`
  );
  if (!yearData || yearData.jobs.length === 0) {
    // Try year-1 as fallback
    const fallbackYear = String(currentYear - 1);
    const fallbackYearPath = jobPath(module, project, fallbackYear);
    const fallbackData = await jGet<{ jobs: { name: string }[] }>(
      `${fallbackYearPath}/api/json?tree=jobs[name]`
    );
    if (!fallbackData || fallbackData.jobs.length === 0) return null;
    return resolveFromJobs(module, project, fallbackYearPath, fallbackData.jobs, cacheKey);
  }

  return resolveFromJobs(module, project, yearPath, yearData.jobs, cacheKey);
}

function resolveFromJobs(
  _module: string, _project: string,
  yearPath: string,
  jobs: { name: string }[],
  cacheKey: string
): ResolvedPath | null {
  // Trigger jobs end with '-jobs'; the instance folder is everything else
  const triggerJob = jobs.find((j) => j.name.endsWith("-jobs"));
  const instanceJob = jobs.find((j) => !j.name.endsWith("-jobs"));
  if (!instanceJob) return null;

  const result: ResolvedPath = {
    yearPath,
    instancePath: `${yearPath}${jobPath(instanceJob.name)}`,
    triggerJobName: triggerJob?.name ?? null,
  };
  resolvedPathCache.set(cacheKey, result);
  return result;
}

function parseCoverage(text: string): { lines: number | null; functions: number | null; branches: number | null } {
  const match = (pattern: RegExp) => {
    const m = text.match(pattern);
    return m ? parseFloat(m[1]!) : null;
  };
  return {
    lines: match(/^lines:\s+([\d.]+)%/m),
    functions: match(/^functions:\s+([\d.]+)%/m),
    branches: match(/^branches:\s+([\d.]+)%/m),
  };
}

// ─── Public API ────────────────────────────────────────────────────────────

export async function getGroupTrend(module: string, project: string, group: string, limit = 20): Promise<BuildTrend[]> {
  const resolved = await resolveInstancePath(module, project);
  if (!resolved) return [];

  const data = await jGet<{
    builds: {
      number: number;
      timestamp: number;
      actions: { _class: string; failCount?: number; skipCount?: number; totalCount?: number }[];
    }[];
  }>(`${resolved.instancePath}${jobPath(group)}/api/json?tree=builds[number,timestamp,actions[_class,failCount,skipCount,totalCount]]`);

  if (!data) return [];

  return data.builds
    .slice(0, limit)
    .reverse()
    .flatMap((b) => {
      const action = b.actions.find((a) => a._class === "hudson.tasks.junit.TestResultAction");
      if (!action || action.totalCount === undefined) return [];
      const failed = action.failCount ?? 0;
      const skipped = action.skipCount ?? 0;
      const passed = action.totalCount - failed - skipped;
      return [{ build: b.number, passed, failed, skipped, timestamp: b.timestamp }];
    });
}

/** Modules PGE (G-…) et bachelors (B-…) ; l'instance Nice (NCE-2-1, NCE-1-1…) est découverte par projet */
const MODULE_PREFIXES = ["G-", "B-"];

export async function getModules(): Promise<string[]> {
  const data = await jGet<{ jobs: { name: string }[] }>("/api/json?tree=jobs[name]");
  if (!data) return [];
  return data.jobs
    .map((j) => j.name)
    .filter((name) => MODULE_PREFIXES.some((p) => name.startsWith(p)))
    .sort((a, b) => a.localeCompare(b));
}

export async function getProjects(module: string): Promise<string[]> {
  const data = await jGet<{ jobs: { name: string }[] }>(
    `${jobPath(module)}/api/json?tree=jobs[name]`
  );
  if (!data) return [];
  return data.jobs.map((j) => j.name);
}

export async function getGroupSummaries(module: string, project: string): Promise<GroupSummary[]> {
  const resolved = await resolveInstancePath(module, project);
  if (!resolved) return [];
  const data = await jGet<{ jobs: { name: string }[] }>(`${resolved.instancePath}/api/json?tree=jobs[name]`);
  if (!data) return [];

  const groups = data.jobs.map((j) => j.name);

  const results = await Promise.all(
    groups.map(async (group): Promise<GroupSummary> => {
      const buildBase = `${resolved.instancePath}${jobPath(group)}/lastBuild`;
      const members = parseMembers(group);

      const [build, banana] = await Promise.all([
        jGet<{
          timestamp: number;
          building: boolean;
          estimatedDuration: number;
          result: string | null;
          actions: { _class: string; failCount?: number; skipCount?: number; totalCount?: number }[];
        }>(`${buildBase}/api/json`),
        jGet<{ mark: number; infractions: CodingStyleInfraction[] }>(
          `${buildBase}/artifact/reports/banana-report.json`
        ),
      ]);

      if (!build) {
        return { group, members, passCount: 0, failCount: 0, totalCount: 0, codingStyleMark: 0, codingStyleInfractions: 0, lastBuildAt: null, estimatedDuration: null, building: false, result: null };
      }

      const testAction = build.actions.find((a) => a._class === "hudson.tasks.junit.TestResultAction");
      const failCount = testAction?.failCount ?? 0;
      const totalCount = testAction?.totalCount ?? 0;
      const passCount = totalCount - failCount - (testAction?.skipCount ?? 0);

      return {
        group,
        members,
        passCount,
        failCount,
        totalCount,
        codingStyleMark: banana?.mark ?? 0,
        codingStyleInfractions: banana?.infractions?.length ?? 0,
        lastBuildAt: build.timestamp,
        estimatedDuration: build.estimatedDuration > 0 ? build.estimatedDuration : null,
        building: build.building,
        result: build.result,
      };
    })
  );

  return results.sort((a, b) => {
    const aRate = a.totalCount > 0 ? a.passCount / a.totalCount : 0;
    const bRate = b.totalCount > 0 ? b.passCount / b.totalCount : 0;
    return bRate - aRate;
  });
}

export async function getGroupDetail(module: string, project: string, group: string): Promise<GroupDetail | null> {
  const resolved = await resolveInstancePath(module, project);
  if (!resolved) return null;
  const buildBase = `${resolved.instancePath}${jobPath(group)}/lastBuild`;

  const [buildInfo, testReport, banana, coverageText] = await Promise.all([
    jGet<{ number: number; artifacts: BuildArtifact[] }>(
      `${buildBase}/api/json?tree=number,artifacts[fileName,relativePath]`
    ),
    jGet<{
      failCount: number;
      passCount: number;
      skipCount: number;
      suites: {
        name: string;
        cases: {
          name: string;
          className: string;
          status: string;
          errorDetails: string | null;
        }[];
      }[];
    }>(`${buildBase}/testReport/api/json`),
    jGet<{ mark: number; infractions: CodingStyleInfraction[] }>(
      `${buildBase}/artifact/reports/banana-report.json`
    ),
    jGetText(`${buildBase}/artifact/reports/coverage_report.txt`),
  ]);

  if (!testReport) return null;

  const suites: TestSuite[] = testReport.suites.map((s) => ({
    name: s.name,
    cases: s.cases.map((c) => ({
      name: c.name,
      className: c.className,
      status: c.status,
      errorDetails: c.errorDetails ?? null,
    })),
  }));

  const groupPath = `${resolved.instancePath}${jobPath(group)}`;
  const buildNumber = buildInfo?.number ?? null;

  return {
    group,
    buildNumber,
    jenkinsUrl: `${JENKINS_URL}${groupPath}/${buildNumber ?? "lastBuild"}/`,
    artifacts: (buildInfo?.artifacts ?? []).map((a) => ({ fileName: a.fileName, relativePath: a.relativePath })),
    members: parseMembers(group),
    passCount: testReport.passCount,
    failCount: testReport.failCount,
    totalCount: testReport.failCount + testReport.passCount + testReport.skipCount,
    suites,
    codingStyle: { mark: banana?.mark ?? 0, infractions: banana?.infractions ?? [] },
    coverage: parseCoverage(coverageText ?? ""),
  };
}

/**
 * Proxy d'un artefact de build Jenkins (trace pédago, rapports…).
 * Le chemin doit figurer dans la liste des artefacts du build : pas de lecture arbitraire.
 */
export async function getGroupArtifact(
  module: string, project: string, group: string, build: number, relativePath: string
): Promise<{ body: ArrayBuffer; contentType: string; fileName: string } | null> {
  const resolved = await resolveInstancePath(module, project);
  if (!resolved) return null;
  const buildBase = `${resolved.instancePath}${jobPath(group)}/${build}`;

  const info = await jGet<{ artifacts: BuildArtifact[] }>(
    `${buildBase}/api/json?tree=artifacts[fileName,relativePath]`
  );
  const artifact = info?.artifacts.find((a) => a.relativePath === relativePath);
  if (!artifact) return null;

  const encodedPath = artifact.relativePath.split("/").map(encodeURIComponent).join("/");
  try {
    const res = await fetch(`${JENKINS_URL}${buildBase}/artifact/${encodedPath}`, {
      headers: { Authorization: `Basic ${AUTH}` },
      redirect: "follow",
    });
    if (!res.ok) return null;
    return {
      body: await res.arrayBuffer(),
      contentType: res.headers.get("content-type") ?? "application/octet-stream",
      fileName: artifact.fileName,
    };
  } catch {
    return null;
  }
}

function buildParamsQs(params: TriggerParams): string {
  const qs = new URLSearchParams({
    VISIBILITY: params.visibility,
    DELIVERY: params.delivery,
    FORCE: String(params.force),
  });
  if (params.checkoutDatetime) qs.set("CHECKOUT_DELIVERY_DATETIME", params.checkoutDatetime);
  return qs.toString();
}

async function postBuild(path: string): Promise<boolean> {
  const crumb = await getCrumb();
  try {
    const res = await fetch(`${JENKINS_URL}${path}`, {
      method: "POST",
      headers: { Authorization: `Basic ${AUTH}`, ...crumb },
      redirect: "follow",
    });
    return res.status === 201 || res.status === 200;
  } catch {
    return false;
  }
}

export async function triggerAll(module: string, project: string, params: TriggerParams): Promise<boolean> {
  const resolved = await resolveInstancePath(module, project);
  if (!resolved || !resolved.triggerJobName) return false;
  return postBuild(`${resolved.yearPath}${jobPath(resolved.triggerJobName)}/buildWithParameters?${buildParamsQs(params)}`);
}

export async function triggerGroup(module: string, project: string, group: string, params: TriggerParams): Promise<boolean> {
  const resolved = await resolveInstancePath(module, project);
  if (!resolved) return false;
  return postBuild(`${resolved.instancePath}${jobPath(group)}/buildWithParameters?${buildParamsQs(params)}`);
}
