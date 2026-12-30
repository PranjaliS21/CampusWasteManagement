import React, { useState, useEffect } from 'react';
import { MapPin, TrendingUp, AlertCircle } from 'lucide-react';
import { Bar } from 'react-chartjs-2';
import { analyticsApi } from '../services/api';
import { CAMPUS_LOCATIONS } from '../constants/locations';
import LoadingState from './LoadingState';
import ErrorMessage from './ErrorMessage';

/**
 * Location-based analytics section for the administrator:
 * bar chart by campus block, summary table, most reported location, pending by location.
 * All figures come from GET /api/analytics/locations — nothing hard-coded.
 */
export const LocationAnalytics = () => {
  const [filter, setFilter] = useState('All');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async (loc) => {
    setLoading(true);
    setError(null);
    try {
      const res = await analyticsApi.getLocations(loc === 'All' ? null : loc);
      setData(res);
    } catch (e) {
      setError('Failed to load location analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(filter); }, [filter]);

  if (loading) return <LoadingState message="Loading location analytics..." />;
  if (error && !data) return <ErrorMessage message={error} onRetry={() => load(filter)} />;

  const { locations = [], counts = [], summary = [], most_reported, total_complaints = 0 } = data || {};

  const hasData = locations.length > 0 && total_complaints > 0;

  const chartData = {
    labels: locations,
    datasets: [{
      label: 'Complaints',
      data: counts,
      backgroundColor: '#2563eb',
      borderRadius: 6,
    }],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    devicePixelRatio: typeof window !== 'undefined' ? Math.max(window.devicePixelRatio || 1, 2) : 2,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(15, 23, 42, 0.94)',
        titleFont: { family: "'Plus Jakarta Sans', sans-serif", size: 12, weight: '700' },
        bodyFont: { family: "'Plus Jakarta Sans', sans-serif", size: 11 },
        padding: 10,
        cornerRadius: 8
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { stepSize: 1, font: { family: "'Plus Jakarta Sans', sans-serif", size: 10 }, color: '#64748b' },
        grid: { color: 'rgba(226, 232, 240, 0.8)' }
      },
      x: {
        grid: { display: false },
        ticks: { font: { family: "'Plus Jakarta Sans', sans-serif", size: 10 }, color: '#64748b' }
      },
    },
  };

  return (
    <section className="panel location-analytics-panel">
      <div className="panel-heading">
        <div>
          <h2>Campus Complaints by Location</h2>
          <p>Live counts per campus block from the complaints database</p>
        </div>
        <div className="filter-group">
          <label>Location:</label>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="All">All Locations</option>
            {CAMPUS_LOCATIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
          </select>
        </div>
      </div>

      {error && (
        <div className="login-error-banner" style={{ margin: '0 16px' }}>
          <AlertCircle size={15} /> <span>{error}</span>
        </div>
      )}

      {!hasData ? (
        <div className="empty-state">
          <MapPin size={32} />
          <p>No complaints have been recorded yet. Once students submit campus grievances, per-block analytics will appear here.</p>
        </div>
      ) : (
        <>
          {most_reported && (
            <div className="location-insight-row">
              <div className="insight-chip">
                <TrendingUp size={15} />
                <span>Most reported: <strong>{most_reported.location}</strong> ({most_reported.total_complaints} complaints)</span>
              </div>
              <div className="insight-chip">
                <span>Total complaints: <strong>{total_complaints}</strong> · Pending: <strong>{data.pending_complaints}</strong></span>
              </div>
            </div>
          )}

          <div className="chart-wrap-wide">
            <Bar data={chartData} options={chartOptions} />
          </div>

          <div className="table-scroll">
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Campus Location</th>
                  <th>Total Complaints</th>
                  <th>Pending</th>
                  <th>Resolved</th>
                  <th>Critical</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((s) => (
                  <tr key={s.location}>
                    <td><span className="location-cell"><MapPin size={13} /> {s.location}</span></td>
                    <td>{s.total_complaints}</td>
                    <td>{s.pending_complaints}</td>
                    <td>{s.resolved_complaints}</td>
                    <td>{s.critical_complaints}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};

export default LocationAnalytics;
