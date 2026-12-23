import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Eye, Play, Database, RefreshCw, XCircle, CheckCircle, Trash2, Edit2, Loader2, Bug, Square } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || '/api';

// Parse ISO timestamp ensuring local time is preserved (prevents UTC +5:30 double conversion)
const parseLocalDate = (ts) => {
  if (!ts) return new Date();
  if (typeof ts === 'string') {
    const cleaned = ts.replace(/(Z|[+-]\d{2}:\d{2})$/, '');
    return new Date(cleaned);
  }
  return new Date(ts);
};

const AuditLogView = ({ message }) => {
  const [openMetric, setOpenMetric] = useState(null);
  const [openField, setOpenField] = useState(null);

  let audit = null;
  if (typeof message === 'string' && message.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(message);
      if (parsed && parsed.audit_version === 2) audit = parsed;
    } catch {
      audit = null;
    }
  }

  if (!audit) {
    return (
      <div style={{ fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: '1.55', whiteSpace: 'pre-line' }}>
        {message}
      </div>
    );
  }

  const { xml = {}, db = {}, sync = {} } = audit;
  const toggleMetric = (key) => setOpenMetric(prev => (prev === key ? null : key));

  const renderSampleList = (items, emptyText = 'No example available') => {
    if (!items || items.length === 0) {
      return <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>{emptyText}</span>;
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {items.slice(0, 2).map((item, idx) => (
          <code key={idx} style={{ fontSize: '0.78rem', background: 'rgba(15,23,42,0.06)', padding: '4px 6px', borderRadius: '4px', wordBreak: 'break-all' }}>
            {typeof item === 'object' ? JSON.stringify(item) : String(item)}
          </code>
        ))}
      </div>
    );
  };

  const fieldEntries = Object.entries(xml.field_audit || {});

  const MetricChip = ({ id, label, value, clickable = true }) => (
    <button
      type="button"
      onClick={() => clickable && toggleMetric(id)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '3px 8px',
        borderRadius: '6px',
        border: openMetric === id ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
        background: openMetric === id ? 'rgba(59,130,246,0.08)' : 'var(--bg-secondary)',
        color: 'var(--text-primary)',
        fontSize: '0.78rem',
        cursor: clickable ? 'pointer' : 'default'
      }}
    >
      <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{label}:</span>
      <strong>{Number(value || 0).toLocaleString()}</strong>
    </button>
  );

  if (sync.status === 'ERROR' && Number(xml.total_xml_records || 0) === 0 && Number(db.inserted || 0) === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem' }}>
        <div style={{ color: '#ef4444', fontWeight: 600 }}>
          Error: {sync.error || 'Sync failed.'}
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          {sync.company ? `Company: ${sync.company}` : ''}
          {sync.report ? ` | Report: ${sync.report}` : ''}
          {sync.completion_time ? ` | Completed: ${sync.completion_time}` : ''}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.82rem' }}>
      <div>
        <div style={{ fontWeight: 700, marginBottom: '4px', color: 'var(--text-primary)' }}>XML Processing</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <MetricChip id="xml_total" label="Total XML Records" value={xml.total_xml_records} />
          <MetricChip id="xml_fetched" label="Fetched" value={xml.fetched} />
          <MetricChip id="xml_valid" label="Valid Records" value={xml.valid_records} />
          <MetricChip id="xml_invalid" label="Invalid Records" value={xml.invalid_records} />
          <MetricChip id="xml_empty" label="Empty Named Fields" value={xml.empty_named_fields} />
          <MetricChip id="xml_pairs" label="Blank / Empty Tags Removed" value={xml.malformed_pairs_removed ?? xml.malformed_tokens_removed} />
        </div>
        {openMetric === 'xml_total' && (
          <div style={{ marginTop: '6px', padding: '8px', borderRadius: '6px', background: 'var(--bg-secondary)' }}>
            <div><strong>Parent Record:</strong> {xml.parent_record_name || 'N/A'}</div>
            {renderSampleList(xml.sample_records)}
          </div>
        )}
        {(openMetric === 'xml_fetched' || openMetric === 'xml_valid') && (
          <div style={{ marginTop: '6px', padding: '8px', borderRadius: '6px', background: 'var(--bg-secondary)' }}>
            {renderSampleList(xml.sample_records)}
          </div>
        )}
        {openMetric === 'xml_invalid' && (
          <div style={{ marginTop: '6px', padding: '8px', borderRadius: '6px', background: 'var(--bg-secondary)' }}>
            {renderSampleList(xml.sample_invalid_records)}
          </div>
        )}
        {(openMetric === 'xml_pairs' || openMetric === 'xml_tokens') && (
          <div style={{ marginTop: '6px', padding: '8px', borderRadius: '6px', background: 'var(--bg-secondary)' }}>
            {renderSampleList(xml.malformed_examples)}
          </div>
        )}
        {openMetric === 'xml_empty' && (
          <div style={{ marginTop: '6px', padding: '8px', borderRadius: '6px', background: 'var(--bg-secondary)', maxHeight: '220px', overflowY: 'auto' }}>
            {fieldEntries.length === 0 ? (
              <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>No example available</span>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                    <th style={{ padding: '4px' }}>Field Name</th>
                    <th style={{ padding: '4px', textAlign: 'right' }}>Empty</th>
                    <th style={{ padding: '4px', textAlign: 'right' }}>Filled</th>
                    <th style={{ padding: '4px', textAlign: 'right' }}>Total</th>
                    <th style={{ padding: '4px' }}>Example</th>
                  </tr>
                </thead>
                <tbody>
                  {fieldEntries.map(([fname, fstat]) => (
                    <React.Fragment key={fname}>
                      <tr style={{ borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                        <td style={{ padding: '4px', fontFamily: 'monospace' }}>{fname}</td>
                        <td style={{ padding: '4px', textAlign: 'right' }}>{fstat.empty.toLocaleString()}</td>
                        <td style={{ padding: '4px', textAlign: 'right' }}>{fstat.filled.toLocaleString()}</td>
                        <td style={{ padding: '4px', textAlign: 'right' }}>{fstat.total.toLocaleString()}</td>
                        <td style={{ padding: '4px' }}>
                          <button
                            type="button"
                            onClick={() => setOpenField(prev => (prev === fname ? null : fname))}
                            style={{ fontSize: '0.72rem', color: 'var(--accent-color)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            {openField === fname ? 'Hide' : 'View Example'}
                          </button>
                        </td>
                      </tr>
                      {openField === fname && (
                        <tr>
                          <td colSpan={5} style={{ padding: '6px', background: 'rgba(59,130,246,0.05)' }}>
                            <div><strong>Empty XML:</strong> <code>{fstat.empty_example || 'No example available'}</code></div>
                            <div><strong>Filled XML:</strong> <code>{fstat.filled_example || 'No example available'}</code></div>
                            <div><strong>Sample Value:</strong> {fstat.sample_value || 'N/A'} | <strong>Record ID:</strong> {fstat.record_id || 'N/A'}</div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      <div>
        <div style={{ fontWeight: 700, marginBottom: '4px', color: 'var(--text-primary)' }}>Database Processing</div>
        {(db.table_name || db.columns_count > 0) && (
          <div style={{ fontSize: '0.78rem', color: 'var(--text-primary)', marginBottom: '6px' }}>
            <strong>Table:</strong> <code>{db.table_name || 'N/A'}</code> | <strong>Columns:</strong> {db.columns_count || 0}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <MetricChip id="db_ins" label="Inserted" value={db.inserted} clickable={false} />
          <MetricChip id="db_upd" label="Updated" value={db.updated} clickable={false} />
          <MetricChip id="db_dup" label="Duplicates" value={db.duplicates} clickable={false} />
          <MetricChip id="db_fail" label="Failed" value={db.failed} clickable={false} />
          <MetricChip id="db_skip" label="Skipped Records" value={db.skipped_records} clickable={false} />
        </div>
        {openMetric === 'db_ins' && <div style={{ marginTop: '6px', padding: '8px', borderRadius: '6px', background: 'var(--bg-secondary)' }}>{renderSampleList(db.sample_inserted)}</div>}
        {openMetric === 'db_upd' && <div style={{ marginTop: '6px', padding: '8px', borderRadius: '6px', background: 'var(--bg-secondary)' }}>{renderSampleList(db.sample_updated)}</div>}
        {openMetric === 'db_dup' && <div style={{ marginTop: '6px', padding: '8px', borderRadius: '6px', background: 'var(--bg-secondary)' }}>{renderSampleList(db.sample_duplicates)}</div>}
        {openMetric === 'db_fail' && <div style={{ marginTop: '6px', padding: '8px', borderRadius: '6px', background: 'var(--bg-secondary)' }}>{renderSampleList(db.sample_failed)}</div>}
        {openMetric === 'db_skip' && <div style={{ marginTop: '6px', padding: '8px', borderRadius: '6px', background: 'var(--bg-secondary)' }}><span style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>No example available</span></div>}
      </div>

      <div>
        <div style={{ fontWeight: 700, marginBottom: '4px', color: 'var(--text-primary)' }}>Sync Information</div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-primary)', lineHeight: '1.55' }}>
          <div><strong>Company:</strong> {sync.company} | <strong>Report:</strong> {sync.report}</div>
          <div><strong>Previous LAST_ALTER_ID:</strong> {sync.previous_alter_id} → <strong>Current LAST_ALTER_ID:</strong> {sync.current_alter_id}</div>
          <div><strong>Start:</strong> {sync.start_time} | <strong>Completed:</strong> {sync.completion_time} | <strong>Status:</strong> {sync.status}</div>
          {sync.error && (
            <div style={{ marginTop: '4px', color: 'var(--danger)', fontWeight: 500, wordBreak: 'break-word' }}>
              <strong>Error:</strong> {sync.error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const CustomSpinner = ({ size = 18, color = "currentColor" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="3" fill={color} />
    <g className="spin" style={{ transformOrigin: 'center' }}>
      <circle cx="12" cy="3" r="3" fill={color} />
      <circle cx="19.79" cy="7.5" r="3" fill={color} />
      <circle cx="19.79" cy="16.5" r="3" fill={color} />
      <circle cx="12" cy="21" r="3" fill={color} />
      <circle cx="4.21" cy="16.5" r="3" fill={color} />
      <circle cx="4.21" cy="7.5" r="3" fill={color} />
    </g>
  </svg>
);

const ConnectorHistory = ({ isEmbedded = false, onConfigUpdated, onRunManualSync, onEditConnection, onSyncStateChange, refreshTrigger }) => {
  const navigate = useNavigate();
  const [configs, setConfigs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [status, setStatus] = useState(null);
  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'MYSQL' | 'SQLSERVER'

  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [selectedConnectionName, setSelectedConnectionName] = useState(null);
  const [connectionLogs, setConnectionLogs] = useState([]);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [connectionToDelete, setConnectionToDelete] = useState(null);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editConfigName, setEditConfigName] = useState('');
  const [editRequestXml, setEditRequestXml] = useState('');
  const [isUpdatingConfig, setIsUpdatingConfig] = useState(false);
  const [isLogsLoading, setIsLogsLoading] = useState(false);
  const [togglingScheduler, setTogglingScheduler] = useState({});

  const handleToggleScheduler = async (config, newTiming) => {
    const connName = config.connection_name;
    setTogglingScheduler(prev => ({ ...prev, [connName]: true }));
    try {
      const res = await api.toggleScheduler(connName, {
        scheduler_timing: newTiming
      });
      const updatedTiming = res.data.scheduler_timing || '';
      setConfigs(prev => prev.map(c => c.connection_name === connName ? { ...c, scheduler_timing: updatedTiming } : c));
      const isActive = Boolean(updatedTiming && !['inactive', 'off', '0', 'none'].includes(updatedTiming.trim().toLowerCase()));
      showToast('success', isActive ? `Auto Sync Activated (${updatedTiming}m)` : `Auto Sync Deactivated`);
    } catch (err) {
      console.error('Failed to toggle scheduler', err);
      showToast('error', 'Failed to update scheduler');
    } finally {
      setTogglingScheduler(prev => ({ ...prev, [connName]: false }));
    }
  };

  const fetchConfigs = async (silent = false) => {
    // Show loading spinner on manual refresh or initial load, never during silent background updates
    if (!silent) setIsLoading(true);
    try {
      const [res, liveRes] = await Promise.all([
        axios.get(`${API_URL}/config`),
        axios.get(`${API_URL}/sync/live-status`).catch(() => ({ data: { statuses: {} } }))
      ]);
      const liveStatuses = liveRes?.data?.statuses || {};

      if (res.data && Array.isArray(res.data)) {
        const configuredList = res.data.map((cfg, idx) => {
          let lastSync = 'Never';
          let syncStatus = 'N/A';
          let rowsProcessed = (cfg.total_rows !== undefined && cfg.total_rows !== null) ? cfg.total_rows : 0;
          const live = liveStatuses[cfg.connection_name];

          if (live) {
            if (live.timestamp) {
              const date = parseLocalDate(live.timestamp);
              lastSync = new Intl.DateTimeFormat('en-US', {
                month: 'short', day: 'numeric',
                hour: '2-digit', minute: '2-digit'
              }).format(date);
            }
            syncStatus = live.status || 'N/A';
            if (rowsProcessed === 0 && live.records_fetched) {
              rowsProcessed = live.records_fetched;
            }
          }

          return {
            id: cfg.id || idx + 1,
            last_sync: lastSync,
            sync_status: syncStatus,
            rows_processed: rowsProcessed,
            last_alter_id: live?.last_alter_id ?? cfg.last_alter_id ?? 0,
            ...cfg
          };
        });

        // Latest added connection always appears on top (id descending)
        configuredList.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));

        setConfigs(configuredList);
      } else {
        setConfigs([]);
      }
    } catch (err) {
      console.error("Failed to fetch configs", err);
      if (!err.response || err.response.status >= 502) {
        setConfigs(prev => prev.map(c => c.sync_status === 'IN_PROGRESS' ? { ...c, sync_status: 'ERROR' } : c));
      }
    } finally {
      if (!silent) {
        setTimeout(() => setIsLoading(false), 400);
      }
    }
  };

  let isFetchingLiveRef = React.useRef(false);
  const fetchLiveStatus = async () => {
    if (isFetchingLiveRef.current) return;
    isFetchingLiveRef.current = true;
    try {
      const res = await axios.get(`${API_URL}/sync/live-status`);
      const statuses = res.data?.statuses || {};
      setConfigs(prevConfigs =>
        prevConfigs.map(cfg => {
          const live = statuses[cfg.connection_name];
          if (!live) return cfg;
          let updatedLastSync = cfg.last_sync;
          if (live.timestamp) {
            const date = parseLocalDate(live.timestamp);
            updatedLastSync = new Intl.DateTimeFormat('en-US', {
              month: 'short', day: 'numeric',
              hour: '2-digit', minute: '2-digit'
            }).format(date);
          }
          return {
            ...cfg,
            sync_status: live.status || cfg.sync_status,
            rows_processed: live.status === 'IN_PROGRESS' ? (live.records_fetched || 0) : cfg.rows_processed,
            last_alter_id: live.last_alter_id !== undefined ? live.last_alter_id : cfg.last_alter_id,
            last_sync: updatedLastSync,
          };
        })
      );
    } catch (err) {
      // If backend is unreachable, stop showing IN_PROGRESS spinners
      if (!err.response || err.response.status >= 502) {
        setConfigs(prev => prev.map(c => c.sync_status === 'IN_PROGRESS' ? { ...c, sync_status: 'ERROR' } : c));
      }
    } finally {
      isFetchingLiveRef.current = false;
    }
  };

  useEffect(() => {
    fetchConfigs(refreshTrigger > 0);
  }, [refreshTrigger]);

  const isAnySyncRunning = isSyncingAll || isRunning || configs.some(c => c.sync_status === 'IN_PROGRESS');

  // Fast silent AJAX polling (2s) while a sync is running, slower (10s) when idle
  useEffect(() => {
    const pollMs = isAnySyncRunning ? 2000 : 10000;
    const interval = setInterval(() => {
      fetchLiveStatus();
    }, pollMs);

    return () => clearInterval(interval);
  }, [isAnySyncRunning]);

  useEffect(() => {
    if (onSyncStateChange) {
      onSyncStateChange(isAnySyncRunning);
    }
  }, [isAnySyncRunning, onSyncStateChange]);

  const showToast = (type, msg) => {
    setStatus({ type, msg });
    setTimeout(() => {
      setStatus(null);
    }, 5000);
  };

  const fetchConnectionLogs = async (connection_name) => {
    setIsLogsLoading(true);
    try {
      const res = await axios.get(`${API_URL}/logs?connection_name=${connection_name}&limit=50`);
      setConnectionLogs(res.data.logs || []);
    } catch (e) {
      console.error("Failed to fetch logs", e);
    } finally {
      setIsLogsLoading(false);
    }
  };

  const handleViewLogs = (connection_name) => {
    setSelectedConnectionName(connection_name);
    setIsLogModalOpen(true);
    setConnectionLogs([]);
    fetchConnectionLogs(connection_name);
  };

  useEffect(() => {
    let interval;
    if (isLogModalOpen && selectedConnectionName) {
      interval = setInterval(async () => {
        try {
          const res = await axios.get(`${API_URL}/logs?connection_name=${selectedConnectionName}&limit=50`);
          if (res.data && res.data.logs) {
            setConnectionLogs(res.data.logs);
          }
        } catch (e) { }
      }, 2000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isLogModalOpen, selectedConnectionName]);

  const handleRun = async (config) => {
    if (isAnySyncRunning) {
      showToast('error', 'A sync is already in progress. Please wait.');
      return;
    }

    // Immediately mark row as IN_PROGRESS for instant UI visual feedback
    setConfigs(prev => prev.map(c =>
      c.connection_name === config.connection_name
        ? { ...c, sync_status: 'IN_PROGRESS' }
        : c
    ));

    if (onRunManualSync) {
      onRunManualSync(config.connection_name);
      return;
    }

    setIsRunning(true);
    showToast('success', 'Sync Started...');
    try {
      const res = await axios.post(`${API_URL}/sync/test`, {
        connection_name: config.connection_name,
        tally_host: config.tally_host,
        tally_port: config.tally_port,
        request_xml: config.request_xml
      });
      showToast('success', 'Sync Completed!');
    } catch (err) {
      showToast('error', 'Sync Failed!');
    } finally {
      setIsRunning(false);
    }
  };

  const handleDeleteClick = (config) => {
    setConnectionToDelete(config);
    setDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!connectionToDelete) return;
    setDeleteModalOpen(false);
    setIsLoading(true);
    try {
      const targetParam = connectionToDelete.id
        ? String(connectionToDelete.id)
        : (connectionToDelete.connection_name ? encodeURIComponent(connectionToDelete.connection_name) : 'blank');
      await axios.delete(`${API_URL}/config/${targetParam}`);
      showToast('success', 'Connection Deleted');
      setConnectionToDelete(null);
      fetchConfigs();
      if (onConfigUpdated) onConfigUpdated();
    } catch (err) {
      showToast('error', 'Delete Failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEditClick = (config) => {
    if (onEditConnection) {
      onEditConnection(config);
      return;
    }
    setEditConfigName(config.connection_name);
    setEditRequestXml(config.request_xml || '');
    setIsEditModalOpen(true);
  };

  const handleUpdateConfig = async () => {
    if (!editConfigName) return;
    setIsUpdatingConfig(true);
    try {
      const configObj = configs.find(c => c.connection_name === editConfigName);
      if (!configObj) return;

      await axios.put(`${API_URL}/config/${editConfigName}`, {
        connection_name: editConfigName,
        tally_host: configObj.tally_host,
        tally_port: configObj.tally_port,
        company_name: configObj.company_name,
        report_name: configObj.report_name,
        database_name: configObj.database_name,
        file_format: configObj.file_format,
        request_xml: editRequestXml
      });
      setIsEditModalOpen(false);

      if (onConfigUpdated) {
        onConfigUpdated(editConfigName);
      } else {
        navigate('/connector', { state: { testConnection: editConfigName } });
      }
    } catch (err) {
      showToast('error', 'Update Failed!');
    } finally {
      setIsUpdatingConfig(false);
    }
  };

  // --- BEGIN SYNC ALL FUNCTION ---
  const handleSyncAll = async () => {
    if (isAnySyncRunning) {
      showToast('error', 'A sync is already in progress. Please wait.');
      return;
    }
    if (configs.length === 0) {
      showToast('error', 'No connections to sync.');
      return;
    }

    setIsSyncingAll(true);
    showToast('success', 'Starting Sequential Sync All...');

    // Helper to run a single connection and wait for completion
    const runAndWait = async (config, targetEndAlterId = null) => {
      setConfigs(prev => prev.map(c =>
        c.connection_name === config.connection_name ? { ...c, sync_status: 'IN_PROGRESS' } : c
      ));
      try {
        const payload = {
          connection_name: config.connection_name,
          tally_host: config.tally_host,
          tally_port: config.tally_port,
          request_xml: config.request_xml
        };
        if (targetEndAlterId !== null && targetEndAlterId !== undefined) {
          payload.target_end_alter_id = targetEndAlterId;
        }
        const res = await axios.post(`${API_URL}/sync/start`, payload);
        const logId = res.data?.log_id;
        if (logId) {
          while (true) {
            await new Promise(r => setTimeout(r, 2000));
            try {
              const progressRes = await axios.get(`${API_URL}/sync/progress/${logId}`);
              if (progressRes.data?.status !== 'IN_PROGRESS') {
                break;
              }
            } catch (pollErr) {
              console.error(`Polling error for ${config.connection_name}`, pollErr);
              break;
            }
          }
        }
      } catch (err) {
        console.error(`Failed to start sync for ${config.connection_name}`, err);
      }
      await fetchConfigs(true);
    };

    // Group connections by unique Tally company name
    const companyGroups = new Map();
    for (const config of configs) {
      const compKey = (config.company_name || '').trim() || '__DEFAULT__';
      if (!companyGroups.has(compKey)) {
        companyGroups.set(compKey, []);
      }
      companyGroups.get(compKey).push(config);
    }

    // For each company: 1) Individual=Yes, 2) getlastalterid, 3) Individual=No
    for (const [compKey, groupConfigs] of companyGroups.entries()) {
      const individualList = groupConfigs
        .filter(c => c.individual_entity !== false)
        .sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
      const dependentList = groupConfigs
        .filter(c => c.individual_entity === false)
        .sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));

      for (const config of individualList) {
        await runAndWait(config, null);
      }

      if (dependentList.length > 0) {
        let targetEndAlterId = null;
        try {
          const sample = dependentList[0];
          const alterRes = await axios.post(`${API_URL}/tally/getlastalterid`, {
            tally_host: sample.tally_host,
            tally_port: sample.tally_port,
            company_name: sample.company_name
          });
          targetEndAlterId = alterRes.data?.last_alter_id ?? null;
        } catch (alterErr) {
          console.error(`Failed to fetch GETLASTALTERID for ${compKey}`, alterErr);
          showToast('error', alterErr.response?.data?.detail || `Failed to fetch GETLASTALTERID for ${compKey}`);
          continue;
        }

        for (const config of dependentList) {
          await runAndWait(config, targetEndAlterId);
        }
      }
    }

    showToast('success', 'Sync All completed!');
    setIsSyncingAll(false);
  };
  // --- END SYNC ALL STATE & FUNCTION ---

  const mysqlCount = configs.filter(c => (c.db_type || 'mysql').toLowerCase() !== 'sqlserver').length;
  const mssqlCount = configs.filter(c => (c.db_type || 'mysql').toLowerCase() === 'sqlserver').length;

  const filteredConfigs = configs.filter(config => {
    const isMssql = (config.db_type || 'mysql').toLowerCase() === 'sqlserver';
    if (activeTab === 'MYSQL') return !isMssql;
    if (activeTab === 'SQLSERVER') return isMssql;
    return true;
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          {!isEmbedded && <h1 className="page-title" style={{ margin: 0 }}>Connector History</h1>}
          {isEmbedded && <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Configured Connections</h2>}

          {/* Database Filter Tabs */}
          <div style={{
            display: 'inline-flex',
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
            padding: '3px',
            borderRadius: '8px',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            gap: '4px'
          }}>
            <button
              type="button"
              onClick={() => setActiveTab('ALL')}
              style={{
                padding: '4px 12px',
                borderRadius: '6px',
                fontSize: '0.82rem',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activeTab === 'ALL' ? 'var(--accent-color, #3b82f6)' : 'transparent',
                color: activeTab === 'ALL' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              All ({configs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('MYSQL')}
              style={{
                padding: '4px 12px',
                borderRadius: '6px',
                fontSize: '0.82rem',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activeTab === 'MYSQL' ? 'var(--accent-color, #3b82f6)' : 'transparent',
                color: activeTab === 'MYSQL' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              MySQL ({mysqlCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SQLSERVER')}
              style={{
                padding: '4px 12px',
                borderRadius: '6px',
                fontSize: '0.82rem',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activeTab === 'SQLSERVER' ? 'var(--accent-color, #3b82f6)' : 'transparent',
                color: activeTab === 'SQLSERVER' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              SQL Server ({mssqlCount})
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          {/* --- BEGIN SYNC ALL BUTTON --- */}
          <button
            className="btn btn-primary"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              opacity: (isSyncingAll || isLoading || configs.length === 0 || isAnySyncRunning) ? 0.6 : 1,
              cursor: (isSyncingAll || isLoading || configs.length === 0 || isAnySyncRunning) ? 'not-allowed' : 'pointer'
            }}
            onClick={handleSyncAll}
            disabled={isSyncingAll || isLoading || configs.length === 0 || isAnySyncRunning}
            title={isAnySyncRunning ? "A sync is currently in progress. Please wait..." : "Sync all active connections sequentially"}
          >
            {isSyncingAll ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
            Sync All
          </button>
          {/* --- END SYNC ALL BUTTON --- */}

          <button
            className="btn"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.1)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}
            onClick={() => fetchConfigs()}
            disabled={isLoading}
          >
            <RefreshCw size={18} className={isLoading ? "spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Connection Name</th>
                <th>Database Name</th>
                <th>Company Name</th>
                <th>Report Name</th>
                <th>Individual</th>
                <th>Status</th>
                <th>Rows Processed</th>
                <th>Last Alter ID</th>
                <th>Scheduler</th>
                <th>Last Sync</th>
                <th style={{ textAlign: 'center', minWidth: '140px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && configs.length === 0 ? (
                <tr>
                  <td colSpan="11" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-secondary)' }}>
                    <Loader2 size={36} className="spin" style={{ margin: '0 auto 12px', color: 'var(--accent-color)', display: 'block' }} />
                    <p style={{ margin: 0, fontWeight: 500, fontSize: '0.95rem' }}>Fetching connections... Please wait</p>
                  </td>
                </tr>
              ) : filteredConfigs.length === 0 ? (
                <tr>
                  <td colSpan="10" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-secondary)' }}>
                    <Database size={48} style={{ opacity: 0.5, marginBottom: '16px', display: 'inline-block' }} />
                    <p style={{ margin: 0 }}>
                      {configs.length === 0
                        ? 'No active connections found.'
                        : `No ${activeTab === 'MYSQL' ? 'MySQL' : activeTab === 'SQLSERVER' ? 'SQL Server' : ''} connections found.`}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredConfigs.map((config) => (
                  <tr key={config.id}>
                    <td style={{ fontWeight: 500, color: 'var(--accent-color)' }}>
                      {config.connection_name ? config.connection_name : <span style={{ fontStyle: 'italic', color: 'var(--text-secondary)' }}>(Unnamed #{config.id})</span>}
                    </td>
                    <td style={{ fontFamily: 'monospace', fontSize: '0.88rem', color: 'var(--accent-color)', fontWeight: 600 }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{
                          fontSize: '0.68rem',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          backgroundColor: config.db_type === 'sqlserver' ? 'rgba(234, 88, 12, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                          color: config.db_type === 'sqlserver' ? '#fb923c' : '#34d399',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px'
                        }}>
                          {config.db_type === 'sqlserver' ? 'MSSQL' : 'MySQL'}
                        </span>
                        <span>{config.database_name || 'N/A'}</span>
                      </div>
                    </td>
                    <td style={{ fontWeight: 500 }}>{config.company_name || 'N/A'}</td>
                    <td>
                      <span style={{ fontWeight: 600, padding: '2px 8px', borderRadius: '4px', backgroundColor: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-color)' }}>
                        {config.report_name || 'N/A'}
                      </span>
                    </td>
                    <td>
                      <span style={{
                        fontWeight: 600,
                        fontSize: '0.78rem',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        backgroundColor: config.individual_entity !== false ? 'rgba(16, 185, 129, 0.12)' : 'rgba(156, 163, 175, 0.15)',
                        color: config.individual_entity !== false ? 'var(--success)' : 'var(--text-secondary)'
                      }}>
                        {config.individual_entity !== false ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td>
                      {isLoading ? (
                        <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>
                          <CustomSpinner size={18} color="var(--text-secondary)" />
                        </span>
                      ) : config.sync_status === 'IN_PROGRESS' ? (
                        <span style={{ color: 'var(--warning)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                          In Progress...
                        </span>
                      ) : config.sync_status === 'SUCCESS' ? (
                        <span style={{ color: 'var(--success)', fontWeight: 600 }}>Success</span>
                      ) : config.sync_status === 'ERROR' ? (
                        <span style={{ color: 'var(--danger)', fontWeight: 600 }}>Failed</span>
                      ) : (
                        <span style={{ color: 'var(--text-secondary)' }}>{config.sync_status}</span>
                      )}
                    </td>
                    <td style={{ fontWeight: 500 }}>
                      {isLoading ? (
                        <CustomSpinner size={18} color="var(--text-secondary)" />
                      ) : config.sync_status === 'IN_PROGRESS' ? (
                        config.rows_processed > 0 ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            {config.rows_processed.toLocaleString()}
                            <CustomSpinner size={15} color="var(--text-secondary)" />
                          </span>
                        ) : (
                          <CustomSpinner size={18} color="var(--text-secondary)" />
                        )
                      ) : (
                        config.rows_processed.toLocaleString()
                      )}
                    </td>
                    <td style={{ fontWeight: 500 }}>
                      {isLoading ? (
                        <CustomSpinner size={18} color="var(--text-secondary)" />
                      ) : config.sync_status === 'IN_PROGRESS' ? (
                        (config.last_alter_id || 0) > 0 ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            {(config.last_alter_id || 0).toLocaleString()}
                            <CustomSpinner size={15} color="var(--text-secondary)" />
                          </span>
                        ) : (
                          <CustomSpinner size={18} color="var(--text-secondary)" />
                        )
                      ) : (
                        (config.last_alter_id || 0).toLocaleString()
                      )}
                    </td>
                    <td>
                      {(() => {
                        const timing = (config.scheduler_timing || '').trim().toLowerCase();
                        const isActive = Boolean(timing && !['inactive', 'off', '0', 'none', ''].includes(timing));

                        return isActive ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--success)', fontWeight: 600, fontSize: '0.8rem', padding: '4px 10px', backgroundColor: 'rgba(16, 185, 129, 0.1)', borderRadius: '20px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                            <span className="blink-dot" style={{ backgroundColor: 'var(--success)' }}></span> Active
                          </div>
                        ) : (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.8rem', padding: '4px 10px', backgroundColor: 'rgba(156, 163, 175, 0.1)', borderRadius: '20px', border: '1px solid rgba(156, 163, 175, 0.2)' }}>
                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'var(--text-secondary)' }}></span> Inactive
                          </div>
                        );
                      })()}
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{config.last_sync}</td>
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                        <button
                          className="btn"
                          style={{ padding: '6px 8px', backgroundColor: 'rgba(255, 255, 255, 0.05)' }}
                          title="View Logs & Payload"
                          onClick={() => handleViewLogs(config.connection_name)}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          className="btn"
                          style={{
                            padding: '6px 8px',
                            backgroundColor: 'rgba(59, 130, 246, 0.1)',
                            color: 'var(--accent-color)',
                            opacity: config.sync_status === 'IN_PROGRESS' ? 0.4 : 1,
                            cursor: config.sync_status === 'IN_PROGRESS' ? 'not-allowed' : 'pointer'
                          }}
                          title={config.sync_status === 'IN_PROGRESS' ? 'Cannot edit while sync is in progress' : 'Edit Configuration'}
                          disabled={config.sync_status === 'IN_PROGRESS'}
                          onClick={() => handleEditClick(config)}
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          className="btn"
                          style={{
                            padding: '6px 8px',
                            backgroundColor: 'rgba(16, 185, 129, 0.1)',
                            color: 'var(--success)',
                            opacity: (isRunning || isAnySyncRunning || config.sync_status === 'IN_PROGRESS') ? 0.35 : 1,
                            cursor: (isRunning || isAnySyncRunning || config.sync_status === 'IN_PROGRESS') ? 'not-allowed' : 'pointer'
                          }}
                          title={(isRunning || isAnySyncRunning || config.sync_status === 'IN_PROGRESS') ? "Sync in progress. Please wait..." : "Run Sync Now"}
                          onClick={() => handleRun(config)}
                          disabled={isRunning || isAnySyncRunning || config.sync_status === 'IN_PROGRESS'}
                        >
                          <Play size={15} />
                        </button>
                        <button
                          className="btn"
                          style={{
                            padding: '6px 8px',
                            backgroundColor: 'rgba(99, 102, 241, 0.1)',
                            color: '#6366f1',
                            opacity: (isRunning || isAnySyncRunning || config.sync_status === 'IN_PROGRESS') ? 0.35 : 1,
                            cursor: (isRunning || isAnySyncRunning || config.sync_status === 'IN_PROGRESS') ? 'not-allowed' : 'pointer'
                          }}
                          title="Debug Sync (Run & Show Response)"
                          onClick={() => handleRun(config)}
                          disabled={isRunning || isAnySyncRunning || config.sync_status === 'IN_PROGRESS'}
                        >
                          <Bug size={15} />
                        </button>
                        {config.sync_status === 'IN_PROGRESS' && (
                          <button
                            className="btn"
                            style={{ padding: '6px 8px', backgroundColor: 'rgba(239, 68, 68, 0.15)', color: 'var(--danger)' }}
                            title="Stop Stuck Sync"
                            onClick={async () => {
                              try {
                                await axios.post(`${API_URL}/sync/stop`, { connection_name: config.connection_name });
                                fetchConfigs();
                              } catch (err) {
                                console.error('Failed to stop sync:', err);
                              }
                            }}
                          >
                            <Square size={14} />
                          </button>
                        )}
                        <button
                          className="btn"
                          style={{
                            padding: '6px 8px',
                            backgroundColor: 'rgba(239, 68, 68, 0.1)',
                            color: 'var(--danger)',
                            opacity: config.sync_status === 'IN_PROGRESS' ? 0.4 : 1,
                            cursor: config.sync_status === 'IN_PROGRESS' ? 'not-allowed' : 'pointer'
                          }}
                          title={config.sync_status === 'IN_PROGRESS' ? 'Cannot delete while sync is in progress' : 'Delete Connection'}
                          disabled={config.sync_status === 'IN_PROGRESS'}
                          onClick={() => handleDeleteClick(config)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {status && (
        <div className={`toast`} style={{
          backgroundColor: 'var(--bg-panel)',
          color: status.type === 'success' ? 'var(--success)' : 'var(--danger)',
          borderLeft: `4px solid ${status.type === 'success' ? 'var(--success)' : 'var(--danger)'}`,
          maxWidth: '520px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          {status.type === 'success' ? <CheckCircle size={24} style={{ flexShrink: 0 }} /> : <XCircle size={24} style={{ flexShrink: 0 }} />}
          <span style={{ fontWeight: 500, wordBreak: 'break-word', flex: 1 }}>{status.msg}</span>
          <button
            type="button"
            onClick={() => setStatus(null)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
              padding: '0 4px',
              fontSize: '1.2rem',
              lineHeight: 1,
              marginLeft: '8px'
            }}
            title="Close"
          >
            ✕
          </button>
        </div>
      )}

      {/* Sliding Panel for Logs */}
      <div className={`sliding-panel-overlay ${isLogModalOpen ? 'open' : ''}`} onClick={() => setIsLogModalOpen(false)}></div>
      <div className={`sliding-panel ${isLogModalOpen ? 'open' : ''}`}>
        <div className="sliding-panel-header">
          <h2 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-primary)' }}>Logs: <span style={{ color: 'var(--accent-color)' }}>{selectedConnectionName}</span></h2>
          <button className="btn" style={{ padding: '8px', color: 'var(--text-secondary)', background: 'transparent' }} onClick={() => setIsLogModalOpen(false)}>
            <XCircle size={24} />
          </button>
        </div>
        <div className="sliding-panel-body">
          {isLogsLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '200px' }}>
              <div style={{ position: 'relative', width: '64px', height: '64px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                <div style={{
                  position: 'absolute',
                  width: '100%', height: '100%',
                  border: '4px solid rgba(59, 130, 246, 0.2)',
                  borderTopColor: 'var(--accent-color)',
                  borderBottomColor: 'var(--accent-color)',
                  borderRadius: '50%',
                  animation: 'spin 1.5s cubic-bezier(0.68, -0.55, 0.265, 1.55) infinite'
                }}></div>
                <div style={{
                  position: 'absolute',
                  width: '70%', height: '70%',
                  border: '3px solid rgba(59, 130, 246, 0.1)',
                  borderLeftColor: 'var(--accent-color)',
                  borderRightColor: 'var(--accent-color)',
                  borderRadius: '50%',
                  animation: 'spin 1s linear infinite reverse'
                }}></div>
                <Database size={24} color="var(--accent-color)" />
              </div>
            </div>
          ) : (() => {
            const visibleLogs = connectionLogs.filter(
              (log) => !/^(Batch #\d+:|Alter ID range #\d+:)/i.test((log.message || '').trim())
            );
            if (visibleLogs.length === 0) {
              return (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
                  <Database size={48} style={{ opacity: 0.3, marginBottom: '16px' }} />
                  <p>No logs found for this connection.</p>
                </div>
              );
            }
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {visibleLogs.map((log) => {
                  const isSuccess = log.status === 'SUCCESS';
                  const isInProgress = log.status === 'IN_PROGRESS';
                  const borderColor = isSuccess
                    ? 'rgba(16, 185, 129, 0.25)'
                    : (isInProgress ? 'rgba(245, 158, 11, 0.35)' : 'rgba(239, 68, 68, 0.25)');
                  const barColor = isSuccess
                    ? 'var(--success)'
                    : (isInProgress ? 'var(--warning, #f59e0b)' : 'var(--danger)');
                  const statusColor = isSuccess
                    ? 'var(--success)'
                    : (isInProgress ? 'var(--warning, #f59e0b)' : 'var(--danger)');

                  return (
                    <div key={log.id} style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderRadius: '12px',
                      border: `1px solid ${borderColor}`,
                      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
                      overflow: 'hidden',
                      position: 'relative'
                    }}>
                      <div style={{
                        position: 'absolute', top: 0, left: 0, bottom: 0, width: '4px',
                        backgroundColor: barColor
                      }}></div>

                      <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {isSuccess ? (
                              <CheckCircle size={18} color="var(--success)" />
                            ) : isInProgress ? (
                              <Loader2 size={18} className="spin" color="var(--warning, #f59e0b)" />
                            ) : (
                              <XCircle size={18} color="var(--danger)" />
                            )}
                            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: statusColor, letterSpacing: '0.5px' }}>
                              {isInProgress ? 'IN PROGRESS...' : log.status}
                            </span>
                          </div>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(parseLocalDate(log.timestamp))}
                          </span>
                        </div>

                        <AuditLogView message={log.message} />

                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <span style={{
                            fontSize: '0.75rem',
                            padding: '4px 10px',
                            borderRadius: '12px',
                            backgroundColor: 'rgba(59, 130, 246, 0.1)',
                            color: 'var(--accent-color)',
                            fontWeight: 500
                          }}>
                            Records Fetched: {log.records_fetched}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '420px', textAlign: 'center', padding: '32px 28px', borderRadius: '16px', boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px' }}>
              <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: '16px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Trash2 size={40} color="var(--danger)" />
              </div>
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '10px', color: 'var(--text-primary)' }}>Delete Connection?</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '28px', fontSize: '0.925rem', lineHeight: '1.5' }}>
              Are you sure you want to delete the connection <strong style={{ color: 'var(--text-primary)' }}>"{connectionToDelete?.connection_name || `Unnamed #${connectionToDelete?.id}`}"</strong>? This will permanently stop the sync for this configuration.
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '8px' }}>
              <button
                type="button"
                className="btn"
                style={{
                  flex: 1,
                  height: '42px',
                  padding: '0 20px',
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: '8px',
                  fontWeight: 600,
                  fontSize: '0.925rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
                }}
                onClick={() => setDeleteModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                style={{
                  flex: 1,
                  height: '42px',
                  padding: '0 20px',
                  backgroundColor: 'var(--danger)',
                  border: '1px solid var(--danger)',
                  color: '#ffffff',
                  borderRadius: '8px',
                  fontWeight: 600,
                  fontSize: '0.925rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(239, 68, 68, 0.25)',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.filter = 'brightness(1.1)';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.filter = 'none';
                  e.currentTarget.style.transform = 'none';
                }}
                onClick={confirmDelete}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit XML Modal */}
      {isEditModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ width: '90%', maxWidth: '800px', maxHeight: '90vh', padding: '24px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h2 style={{ margin: 0 }}>Edit XML Payload: {editConfigName}</h2>
              <button className="btn" style={{ background: 'transparent', padding: '8px', color: 'var(--text-secondary)' }} onClick={() => setIsEditModalOpen(false)}>
                <XCircle size={24} />
              </button>
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: '350px', position: 'relative' }}>
              <textarea
                style={{
                  flex: 1,
                  backgroundColor: 'var(--bg-panel)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  padding: '16px',
                  fontFamily: 'monospace',
                  color: 'var(--text-primary)',
                  resize: 'none',
                  minHeight: '300px'
                }}
                value={editRequestXml}
                onChange={e => setEditRequestXml(e.target.value)}
              />
              {isUpdatingConfig && (
                <div style={{
                  position: 'absolute',
                  top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: 'rgba(255, 255, 255, 0.15)',
                  backdropFilter: 'blur(4px)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderRadius: '6px',
                  zIndex: 10
                }}>
                  <div style={{ position: 'relative', width: '64px', height: '64px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                    <div style={{
                      position: 'absolute',
                      width: '100%', height: '100%',
                      border: '4px solid rgba(59, 130, 246, 0.2)',
                      borderTopColor: 'var(--accent-color)',
                      borderBottomColor: 'var(--accent-color)',
                      borderRadius: '50%',
                      animation: 'spin 1.5s cubic-bezier(0.68, -0.55, 0.265, 1.55) infinite'
                    }}></div>
                    <div style={{
                      position: 'absolute',
                      width: '70%', height: '70%',
                      border: '3px solid rgba(59, 130, 246, 0.1)',
                      borderLeftColor: 'var(--accent-color)',
                      borderRightColor: 'var(--accent-color)',
                      borderRadius: '50%',
                      animation: 'spin 1s linear infinite reverse'
                    }}></div>
                    <Database size={24} color="var(--accent-color)" />
                  </div>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '24px', gap: '12px' }}>
              <button
                className="btn"
                style={{ backgroundColor: 'rgba(255, 255, 255, 0.1)', padding: '10px 24px' }}
                onClick={() => setIsEditModalOpen(false)}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                style={{ backgroundColor: 'var(--warning)', borderColor: 'var(--warning)', padding: '10px 24px', display: 'flex', alignItems: 'center', gap: '8px' }}
                onClick={handleUpdateConfig}
                disabled={isUpdatingConfig}
              >
                {isUpdatingConfig ? <RefreshCw size={16} className="spin" /> : <Edit2 size={16} />}
                Update Configuration
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default ConnectorHistory;
