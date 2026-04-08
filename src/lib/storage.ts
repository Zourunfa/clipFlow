import type { WorkflowDocument, WorkflowTemplate } from '../types/workflow';

const WORKSPACE_KEY = 'clipflow:workspace:v1';
const TEMPLATE_KEY = 'clipflow:templates:v1';

export function loadWorkspace(): WorkflowDocument | null {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_KEY);
    if (!raw) {
      return null;
    }

    return JSON.parse(raw) as WorkflowDocument;
  } catch {
    return null;
  }
}

export function saveWorkspace(document: WorkflowDocument) {
  window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify(document));
}

export function loadTemplates(): WorkflowTemplate[] {
  try {
    const raw = window.localStorage.getItem(TEMPLATE_KEY);
    if (!raw) {
      return [];
    }

    return JSON.parse(raw) as WorkflowTemplate[];
  } catch {
    return [];
  }
}

export function saveTemplates(templates: WorkflowTemplate[]) {
  window.localStorage.setItem(TEMPLATE_KEY, JSON.stringify(templates));
}
