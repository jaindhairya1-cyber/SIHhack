'use client'

import { useState } from 'react'
import {
  Sparkles, TrendingUp, Clock, AlertTriangle, CheckCircle2, Layers,
  MapPin, Lightbulb, ArrowUpRight, Check, RefreshCw
} from 'lucide-react'
import { computeRealAnalytics } from '@/lib/warm-analytics-data'
import type { Complaint } from '@/lib/admin-data'

export function WarmAiAnalytics({ complaints = [] }: { complaints?: Complaint[] }) {
  const [selectedArea, setSelectedArea] = useState<string>('All Wards')
  const [timeRange, setTimeRange] = useState<string>('Last 7 Days')
  const [isRefreshing, setIsRefreshing] = useState(false)

  // Compute live analytics from real backend complaints
  const currentData = computeRealAnalytics(complaints, selectedArea)

  // Extract unique areas from real complaints
  const uniqueAreas = Array.from(new Set(complaints.map(c => c.location).filter(Boolean)))

  const handleRefresh = () => {
    setIsRefreshing(true)
    setTimeout(() => setIsRefreshing(false), 400)
  }

  return (
    <div className="space-y-6">
      
      {/* Header & Area Filter Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Operational &amp; Lifecycle Analytics</h1>
          <p className="text-sm text-gray-500">Live operational reporting computed from registered civic grievances</p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Area Filter */}
          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-[#EAE5D9] shadow-sm">
            <MapPin size={14} className="text-[#2E6F65]" />
            <span className="text-xs font-bold text-gray-600">Area:</span>
            <select
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="text-xs font-semibold text-gray-900 bg-transparent outline-none cursor-pointer"
            >
              <option value="All Wards">All Wards / City-wide</option>
              {uniqueAreas.map(area => (
                <option key={area} value={area}>{area}</option>
              ))}
            </select>
          </div>

          {/* Time Range */}
          <div className="bg-white px-3 py-2 rounded-xl border border-[#EAE5D9] shadow-sm">
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value)}
              className="text-xs font-semibold text-gray-900 bg-transparent outline-none cursor-pointer"
            >
              <option value="Last 7 Days">Last 7 Days</option>
              <option value="Last 30 Days">Last 30 Days</option>
              <option value="All Time">All Time</option>
            </select>
          </div>

          <button
            onClick={handleRefresh}
            className="p-2.5 bg-white border border-[#EAE5D9] rounded-xl hover:bg-gray-50 transition-colors shadow-sm text-gray-600"
            title="Refresh Live Data"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin text-[#2E6F65]' : ''} />
          </button>
        </div>
      </div>

      {/* 1. Operational Executive Summary */}
      <div className="p-5 bg-white rounded-2xl border border-[#EAE5D9] shadow-sm relative overflow-hidden">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="p-2 bg-[#2E6F65]/10 rounded-xl text-[#2E6F65]">
            <Sparkles size={18} />
          </div>
          <h3 className="font-bold text-base text-gray-900">Operational Executive Summary</h3>
          <span className="text-[10px] uppercase font-extrabold tracking-wider bg-[#2E6F65] text-white px-2 py-0.5 rounded-full">
            Database-Backed
          </span>
        </div>
        <p className="text-sm text-gray-700 leading-relaxed max-w-4xl">{currentData.summary}</p>

        <div className="mt-4 pt-3 border-t border-[#EAE5D9] flex flex-wrap items-center gap-6 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-gray-500">Resolution Rate:</span>
            <span className="font-bold text-[#2E6F65] bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              {currentData.sentimentScore}%
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-gray-500">Live Sample Size:</span>
            <span className="font-bold text-gray-900">{complaints.length} Grievance(s)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-gray-500">Active Locality:</span>
            <span className="font-bold text-gray-900">{selectedArea}</span>
          </div>
        </div>
      </div>

      {/* 2 & 3: Department Performance + SLA Risk Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Department Performance */}
        <div className="lg:col-span-2 p-5 bg-white rounded-2xl border border-[#EAE5D9] shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="font-bold text-base text-gray-900">Department Performance</h3>
              <p className="text-xs text-gray-500">Resolution Count &amp; Rate by Municipal Division</p>
            </div>
            <TrendingUp size={16} className="text-[#2E6F65]" />
          </div>

          {currentData.departments.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">
              No department grievances logged yet.
            </div>
          ) : (
            <div className="space-y-4">
              {currentData.departments.map((dept, idx) => (
                <div key={idx} className="p-3 bg-gray-50/70 rounded-xl border border-[#EAE5D9]/70">
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-xs font-bold text-gray-900">{dept.name}</span>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-gray-500">{dept.resolved} / {dept.total} resolved</span>
                      <span className="font-bold text-[#2E6F65]">{dept.resolutionRate}%</span>
                    </div>
                  </div>
                  {/* Progress bar */}
                  <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden mb-2">
                    <div className="bg-[#2E6F65] h-full rounded-full transition-all duration-500" style={{ width: `${dept.resolutionRate}%` }} />
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                    <Clock size={12} className="text-gray-400" />
                    <span>Average Operational Window: <strong>{dept.avgTimeHours} hrs</strong></span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* SLA Risk & Breached Analysis */}
        <div className="p-5 bg-white rounded-2xl border border-[#EAE5D9] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-base text-gray-900">SLA Tracking Status</h3>
              <AlertTriangle size={16} className="text-orange-500" />
            </div>

            <div className="grid grid-cols-3 gap-2 text-center mb-4">
              <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-100">
                <p className="text-[10px] font-bold text-emerald-700 uppercase">On-Track</p>
                <p className="text-xl font-extrabold text-emerald-800">{currentData.slaAnalysis.onTrack}</p>
              </div>
              <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-100">
                <p className="text-[10px] font-bold text-amber-700 uppercase">At-Risk</p>
                <p className="text-xl font-extrabold text-amber-800">{currentData.slaAnalysis.atRisk}</p>
              </div>
              <div className="p-2.5 bg-rose-50 rounded-xl border border-rose-100">
                <p className="text-[10px] font-bold text-rose-700 uppercase">Breached</p>
                <p className="text-xl font-extrabold text-rose-800">{currentData.slaAnalysis.breached}</p>
              </div>
            </div>

            <div className="p-3 bg-gray-50 rounded-xl border border-[#EAE5D9] text-xs">
              <p className="font-bold text-gray-700 mb-1">Status Overview:</p>
              <p className="text-gray-600 leading-relaxed">{currentData.slaAnalysis.bottleneckReason}</p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#EAE5D9]">
            <p className="text-[11px] text-gray-400">Live metrics updated from active database records.</p>
          </div>
        </div>

      </div>

      {/* 4 & 5: Duplicate Clusters + Area Hotspots */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Duplicate Complaint Clusters */}
        <div className="p-5 bg-white rounded-2xl border border-[#EAE5D9] shadow-sm">
          <div className="flex justify-between items-center mb-3">
            <div>
              <h3 className="font-bold text-base text-gray-900">Duplicate Incident Clusters</h3>
              <p className="text-xs text-gray-500">Autonomous clustering of recurring localized reports</p>
            </div>
            <Layers size={16} className="text-[#E5A040]" />
          </div>

          {currentData.clusters.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">
              No duplicate incident clusters currently flagged by the system.
            </div>
          ) : (
            <div className="space-y-3">
              {currentData.clusters.map((cluster) => (
                <div key={cluster.id} className="p-3.5 bg-gray-50 rounded-xl border border-[#EAE5D9] flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-bold bg-[#E5A040]/15 text-[#E5A040] px-2 py-0.5 rounded-md">
                        {cluster.id} · {cluster.count} Reports
                      </span>
                      <span className="text-[10px] font-bold text-gray-500">
                        {cluster.similarityScore}% semantic match
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-gray-900">{cluster.issue}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-1">
                      <MapPin size={10} /> {cluster.location}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Complaint Hotspots */}
        <div className="p-5 bg-white rounded-2xl border border-[#EAE5D9] shadow-sm">
          <div className="flex justify-between items-center mb-3">
            <div>
              <h3 className="font-bold text-base text-gray-900">Geographic Hotspots</h3>
              <p className="text-xs text-gray-500">Spatial frequency of community grievances</p>
            </div>
            <MapPin size={16} className="text-[#2E6F65]" />
          </div>

          {currentData.hotspots.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">
              No high-density geographic hotspots currently flagged.
            </div>
          ) : (
            <div className="space-y-2.5">
              {currentData.hotspots.map((spot, i) => (
                <div key={i} className="p-3 bg-gray-50 rounded-xl border border-[#EAE5D9] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-2.5 h-2.5 rounded-full ${
                      spot.riskLevel === 'High' ? 'bg-rose-500 ring-2 ring-rose-200' : 'bg-amber-500 ring-2 ring-amber-200'
                    }`} />
                    <div>
                      <p className="text-xs font-bold text-gray-900">{spot.area}</p>
                      <p className="text-[11px] text-gray-500">Dominant: {spot.dominantIssue}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-gray-900">{spot.activeTickets}</span>
                    <span className="text-[10px] text-gray-400 block">active tickets</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

      {/* 6. Supervisory Recommendations */}
      <div className="p-5 bg-white rounded-2xl border border-[#EAE5D9] shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <div className="p-2 bg-[#E5A040]/15 rounded-xl text-[#E5A040]">
            <Lightbulb size={18} />
          </div>
          <div>
            <h3 className="font-bold text-base text-gray-900">Supervisory Recommendations</h3>
            <p className="text-xs text-gray-500">Automated triage suggestions to accelerate resolution</p>
          </div>
        </div>

        {currentData.recommendations.length === 0 ? (
          <div className="py-6 text-center text-xs text-gray-400">
            No pending supervisory recommendations. All routine assignments processed.
          </div>
        ) : (
          <div className="space-y-3 mt-4">
            {currentData.recommendations.map((rec) => (
              <div key={rec.id} className="p-4 bg-gray-50 rounded-xl border border-[#EAE5D9] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider bg-purple-100 text-purple-800 px-2 py-0.5 rounded-md">
                      {rec.id}
                    </span>
                    <span className="text-xs font-bold text-gray-900">{rec.issueIdentified}</span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    <strong>Proposed Solution:</strong> {rec.proposedSolution}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  )
}
