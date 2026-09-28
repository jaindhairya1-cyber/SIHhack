import { api } from './api'

export interface Department {
  id: number | string
  name: string
  code: string
}

// Fallback canonical departments in case backend is loading
export const DEFAULT_DEPARTMENTS: Department[] = [
  { id: 1, name: 'Municipal Corporation', code: 'MUNICIPAL' },
  { id: 2, name: 'Electricity Department', code: 'ELECTRICITY' },
  { id: 3, name: 'Water Supply Department', code: 'WATER' },
  { id: 4, name: 'Public Works Department', code: 'PWD' },
  { id: 5, name: 'Police Department', code: 'POLICE' },
  { id: 11, name: 'Roads & Bridges Department', code: 'ROADS' }
]

let cachedDepts: Department[] | null = null

export async function fetchDepartments(): Promise<Department[]> {
  if (cachedDepts && cachedDepts.length > 0) {
    return cachedDepts
  }
  try {
    const res = await api.get('/api/departments')
    if (res.success && Array.isArray(res.data)) {
      cachedDepts = res.data
      return res.data
    }
  } catch {
    // Graceful fallback to standard departments
  }
  cachedDepts = DEFAULT_DEPARTMENTS
  return DEFAULT_DEPARTMENTS
}

/**
 * Resolve textual department name or user problem description to a valid database department_id
 */
export function resolveDepartmentId(text: string, departments = DEFAULT_DEPARTMENTS): number {
  const t = (text || '').toLowerCase()
  if (t.includes('water') || t.includes('paani') || t.includes('drain') || t.includes('leakage') || t.includes('pipe')) {
    const d = departments.find(dep => dep.code === 'WATER' || dep.name.toLowerCase().includes('water'))
    return d ? Number(d.id) : 3
  }
  if (t.includes('light') || t.includes('bijli') || t.includes('electric') || t.includes('power') || t.includes('pole')) {
    const d = departments.find(dep => dep.code === 'ELECTRICITY' || dep.name.toLowerCase().includes('electric'))
    return d ? Number(d.id) : 2
  }
  if (t.includes('road') || t.includes('pothole') || t.includes('sadak') || t.includes('bridge')) {
    const d = departments.find(dep => dep.code === 'ROADS' || dep.name.toLowerCase().includes('road'))
    return d ? Number(d.id) : 11
  }
  if (t.includes('pwd') || t.includes('construction') || t.includes('building')) {
    const d = departments.find(dep => dep.code === 'PWD' || dep.name.toLowerCase().includes('public works'))
    return d ? Number(d.id) : 4
  }
  if (t.includes('police') || t.includes('theft') || t.includes('traffic')) {
    const d = departments.find(dep => dep.code === 'POLICE' || dep.name.toLowerCase().includes('police'))
    return d ? Number(d.id) : 5
  }
  // Default to Municipal Corporation
  const m = departments.find(dep => dep.code === 'MUNICIPAL' || dep.name.toLowerCase().includes('municipal'))
  return m ? Number(m.id) : 1
}
