import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { Save, CheckCircle, XCircle, Database, Server, Loader2, Eye, EyeOff, Clock } from 'lucide-react';
import ConnectorHistory from './ConnectorHistory';
import { api, API_URL } from '../services/api';

const Connector = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [allConfigs, setAllConfigs] = useState([]);
  const [selectedConnectionName, setSelectedConnectionName] = useState('');
  const [connectionName, setConnectionName] = useState('');
  const [host, setHost] = useState('localhost');
  const [port, setPort] = useState(9000);
  const [companyName, setCompanyName] = useState('');
  const [reportName, setReportName] = useState('');
  const [fileFormat, setFileFormat] = useState('XML');
  const [hasConfig, setHasConfig] = useState(false);
  const [status, setStatus] = useState(null);
  const [isValidating, setIsValidating] = useState(false);
  const [isUpdatingConfig, setIsUpdatingConfig] = useState(false);
  const [isSendingRequest, setIsSendingRequest] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [connectionState, setConnectionState] = useState('unknown');
  const [isHidingToast, setIsHidingToast] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [customRequest, setCustomRequest] = useState('');
  const [dynamicFiltersStr, setDynamicFiltersStr] = useState('{}');
  const [responsePayload, setResponsePayload] = useState('');
  const [syncProgress, setSyncProgress] = useState(0);
  const [syncStatus, setSyncStatus] = useState(null);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const [baselineTally, setBaselineTally] = useState(null);
  const [baselineMysql, setBaselineMysql] = useState(null);

  const [showAddOptions, setShowAddOptions] = useState(false);
  const [isMysqlModalOpen, setIsMysqlModalOpen] = useState(false);
  const [mysqlConfig, setMysqlConfig] = useState({
    db_type: 'mysql',
    host: 'localhost',
    port: '3306',
    username: 'root',
    password: '',
    database: ''
  });
  const [isDbCustomized, setIsDbCustomized] = useState(false);
  const [isMysqlValidating, setIsMysqlValidating] = useState(false);
  const [mysqlConnectionState, setMysqlConnectionState] = useState('unknown');
  const [showPassword, setShowPassword] = useState(false);
  const [isSchedulerActive, setIsSchedulerActive] = useState(false);
  const [schedulerInterval, setSchedulerInterval] = useState('5');
  const [schedulerTime, setSchedulerTime] = useState('13:00');
  const [individualEntity, setIndividualEntity] = useState(true);
  const [isAnySyncRunning, setIsAnySyncRunning] = useState(false);

  const isMysqlConfigMatchingExisting = (cfg) => {
    if (!cfg || !cfg.database || !baselineMysql) {
      return false;
    }

    const typeMatch = (cfg.db_type || 'mysql') === (baselineMysql.db_type || 'mysql');
    const hostMatch = String(cfg.host || '').trim() === String(baselineMysql.host || '').trim();
    const portMatch = Number(cfg.port || 0) === Number(baselineMysql.port || 0);
    const userMatch = String(cfg.username || '').trim() === String(baselineMysql.username || '').trim();
    const passMatch = String(cfg.password || '') === String(baselineMysql.password || '');
    const dbMatch = String(cfg.database || '').trim().toLowerCase() === String(baselineMysql.database || '').trim().toLowerCase();

    return typeMatch && hostMatch && portMatch && userMatch && passMatch && dbMatch;
  };

  const showToast = (type, msg) => {
    setStatus({ type, msg });
    setIsHidingToast(false);

    setTimeout(() => {
      setIsHidingToast(true);
      setTimeout(() => {
        setStatus(null);
        setIsHidingToast(false);
      }, 300);
    }, 5000);
  };

  useEffect(() => {
    sessionStorage.removeItem('tally_customRequest');
    sessionStorage.removeItem('tally_responsePayload');
    fetchConfig();
    fetchMysqlConfig();
  }, []);

  const fetchMysqlConfig = async () => {
    try {
      const res = await axios.get(`${API_URL}/mysql/config`);
      if (res.data) {
        const configData = {
          db_type: res.data.db_type || 'mysql',
          host: res.data.host || 'localhost',
          port: res.data.port || (res.data.db_type === 'sqlserver' ? 1433 : 3306),
          username: res.data.username !== undefined && res.data.username !== null ? res.data.username : (res.data.db_type === 'sqlserver' ? '' : 'root'),
          password: res.data.password || '',
          database: res.data.database_name || ''
        };
        setBaselineMysql(configData);
        setMysqlConfig(configData);
        if (configData.database) {
          setMysqlConnectionState('connected');
        }
      }
    } catch (err) {
      console.error("Could not fetch database config", err);
    }
  };

  const fetchConfig = async () => {
    try {
      const res = await axios.get(`${API_URL}/config`);
      if (Array.isArray(res.data)) {
        setAllConfigs(res.data);
      }

      const testName = location.state?.testConnection;
      const configData = Array.isArray(res.data) && res.data.length > 0
        ? (testName ? res.data.find(c => c.connection_name === testName) || res.data[0] : res.data[0])
        : null;

      if (configData) {
        setSelectedConnectionName(configData.connection_name);
        setHost(configData.tally_host || 'localhost');
        setPort(configData.tally_port || 9000);
        setCompanyName(configData.company_name || '');
        setReportName(configData.report_name || '');
        setFileFormat(configData.file_format || 'XML');
        setBaselineTally({ host: configData.tally_host || 'localhost', port: configData.tally_port || 9000 });

        if (testName || !sessionStorage.getItem('tally_customRequest')) {
          setCustomRequest(configData.request_xml || '');
          sessionStorage.setItem('tally_customRequest', configData.request_xml || '');
        }

        setDynamicFiltersStr(configData.dynamic_filters ? JSON.stringify(configData.dynamic_filters, null, 2) : '');

        setHasConfig(true);
        checkConnectionStatus(configData.tally_host || 'localhost', configData.tally_port || 9000);

        if (testName) {
          runAutoTest(testName, configData.tally_host, configData.tally_port, configData.request_xml);
          navigate(location.pathname, { replace: true, state: {} });
        }
      } else {
        setHasConfig(false);
        setHost('localhost');
        setPort(9000);
        setCompanyName('');
        setReportName('');
        setFileFormat('XML');
        setBaselineTally(null);
      }
    } catch (err) {
      console.error("Could not fetch config", err);
    }
  };

  const triggerAutoTest = async (testName) => {
    try {
      const res = await axios.get(`${API_URL}/config`);
      if (Array.isArray(res.data)) {
        setAllConfigs(res.data);
        const configData = testName
          ? res.data.find(c => c.connection_name === testName)
          : res.data[0];

        if (configData) {
          setSelectedConnectionName(configData.connection_name);
          setHost(configData.tally_host);
          setPort(configData.tally_port);
          setCompanyName(configData.company_name || '');
          setReportName(configData.report_name || '');
          setFileFormat(configData.file_format || 'XML');
          setCustomRequest(configData.request_xml || '');
          setHasConfig(true);

          if (testName) {
            runAutoTest(configData.connection_name, configData.tally_host, configData.tally_port, configData.request_xml);
          }
        } else {
          setHasConfig(false);
          setSelectedConnectionName('');
          setHost('localhost');
          setPort(9000);
          setCompanyName('');
          setReportName('');
          setFileFormat('XML');
          setCustomRequest('');
          setDynamicFiltersStr('{\n  "FROM_DATE": "2024-04-01",\n  "TO_DATE": "2025-03-31"\n}');
          setResponsePayload('');
        }
      }
    } catch (err) {
      console.error("Could not fetch config for auto test", err);
    }
  };

  const handleConnectionChange = (e) => {
    const selectedName = e.target.value;
    setSelectedConnectionName(selectedName);
    const configData = allConfigs.find(c => c.connection_name === selectedName);
    if (configData) {
      setHost(configData.tally_host);
      setPort(configData.tally_port);
      setCompanyName(configData.company_name || '');
      setReportName(configData.report_name || '');
      setFileFormat(configData.file_format || 'XML');
      setCustomRequest(configData.request_xml || '');
      setDynamicFiltersStr(configData.dynamic_filters ? JSON.stringify(configData.dynamic_filters, null, 2) : '{\n  "FROM_DATE": "2024-04-01",\n  "TO_DATE": "2025-03-31"\n}');
      sessionStorage.setItem('tally_customRequest', configData.request_xml || '');
    }
  };

  const handleEditConnection = (config) => {
    setConnectionName(config.connection_name);
    setHost(config.tally_host);
    setPort(config.tally_port);
    setCompanyName(config.company_name || '');
    setReportName(config.report_name || '');
    setFileFormat(config.file_format || 'XML');
    setIndividualEntity(config.individual_entity !== undefined && config.individual_entity !== null ? Boolean(config.individual_entity) : true);
    setCustomRequest(config.request_xml || '');
    setDynamicFiltersStr(config.dynamic_filters ? JSON.stringify(config.dynamic_filters, null, 2) : '');
    const timing = (config.scheduler_timing || '').trim().toLowerCase();
    const isAct = Boolean(timing && !['inactive', 'off', '0', 'none', ''].includes(timing));
    setIsSchedulerActive(isAct);
    if (isAct && timing.startsWith('daily:')) {
      setSchedulerInterval('daily');
      setSchedulerTime(timing.slice(6) || '13:00');
    } else if (isAct && timing === 'daily') {
      setSchedulerInterval('daily');
      setSchedulerTime('00:00');
    } else {
      setSchedulerInterval(isAct && timing.match(/^\d+$/) ? timing : '5');
      setSchedulerTime('13:00');
    }
    setIsEditMode(true);
    setIndividualEntity(config.individual_entity || 'Yes');
    setPrimaryTable(config.primary_table || 'Yes');
    setPrimaryConnectionName(config.primary_connection_name || '');
    setIsDbCustomized(true);
    setConnectionState('connected');
    setBaselineTally({ host: config.tally_host, port: config.tally_port });

    const targetDbType = config.db_type || (baselineMysql && baselineMysql.db_type) || 'mysql';
    const editMysqlConfig = {
      db_type: targetDbType,
      host: config.db_host || (baselineMysql && baselineMysql.host) || 'localhost',
      port: config.db_port || (baselineMysql && baselineMysql.port) || (targetDbType === 'sqlserver' ? 1433 : 3306),
      username: config.db_username !== undefined && config.db_username !== null ? config.db_username : ((baselineMysql && baselineMysql.username) || (targetDbType === 'sqlserver' ? '' : 'root')),
      password: config.db_password !== undefined && config.db_password !== null ? config.db_password : ((baselineMysql && baselineMysql.password) || ''),
      database: config.database_name || (baselineMysql && baselineMysql.database) || ''
    };
    setMysqlConfig(editMysqlConfig);
    setBaselineMysql(editMysqlConfig);
    setMysqlConnectionState('connected');

    setSyncStatus(null);
    setSyncProgress(0);
    setShowPassword(false);
    setIsModalOpen(true);
  };

  const checkConnectionStatus = async (targetHost, targetPort) => {
    try {
      const h = targetHost || host || '127.0.0.1';
      const p = targetPort || port || 9000;
      await axios.post(`${API_URL}/sync/test`, {
        tally_host: h,
        tally_port: Number(p)
      });
      setConnectionState('connected');
    } catch {
      setConnectionState('disconnected');
    }
  };

  const handleValidateConnection = async () => {
    const missing = [];
    if (!connectionName.trim()) missing.push('Connection Name');
    if (!String(host || '').trim()) missing.push('Host');
    if (!String(port || '').trim()) missing.push('Port');
    if (missing.length > 0) {
      showToast('error', `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} required`);
      return;
    }

    setIsValidating(true);
    setStatus(null);

    try {
      await api.testTallyConnection({
        tally_host: host,
        tally_port: port,
        request_xml: ''
      });
      showToast('success', 'Validation Successful!');
      setConnectionState('connected');
      setBaselineTally({ host, port });
    } catch (err) {
      showToast('error', err.response?.data?.detail || 'Validation Failed!');
      setConnectionState('disconnected');
    } finally {
      setIsValidating(false);
    }
  };

  const handleValidateMysqlConnection = async () => {
    const isSqlServer = mysqlConfig.db_type === 'sqlserver';
    const missingFields = [];
    if (!mysqlConfig.host?.trim()) missingFields.push('Host');
    if (!String(mysqlConfig.port || '').trim()) missingFields.push('Port');
    if (!isSqlServer && !mysqlConfig.username?.trim()) missingFields.push('Username');
    if (!mysqlConfig.database?.trim()) missingFields.push('Database Name');
    if (missingFields.length > 0) {
      showToast('error', `${missingFields.join(', ')} ${missingFields.length === 1 ? 'is' : 'are'} required`);
      return;
    }

    setIsMysqlValidating(true);
    setStatus(null);
    setMysqlConnectionState('unknown');

    try {
      const payload = {
        db_type: mysqlConfig.db_type || 'mysql',
        host: mysqlConfig.host,
        port: mysqlConfig.port ? Number(mysqlConfig.port) : (isSqlServer ? 1433 : 3306),
        username: mysqlConfig.username || '',
        password: mysqlConfig.password || '',
        database_name: mysqlConfig.database
      };

      const res = await api.validateDbConfig(payload);
      if (res.data && res.data.status === 'SUCCESS') {
        showToast('success', res.data.message || 'Database Validated Successfully!');
        setMysqlConnectionState('connected');
        setBaselineMysql({ ...mysqlConfig, port: mysqlConfig.port ? Number(mysqlConfig.port) : (isSqlServer ? 1433 : 3306) });
      }
    } catch (err) {
      showToast('error', err.response?.data?.detail || 'Database Validation Failed!');
      setMysqlConnectionState('disconnected');
    } finally {
      setIsMysqlValidating(false);
    }
  };

  const handleSaveMysqlConnection = async () => {
    const isSqlServer = mysqlConfig.db_type === 'sqlserver';
    const missingFields = [];
    if (!mysqlConfig.host?.trim()) missingFields.push('Host');
    if (!String(mysqlConfig.port || '').trim()) missingFields.push('Port');
    if (!isSqlServer && !mysqlConfig.username?.trim()) missingFields.push('Username');
    if (!mysqlConfig.database?.trim()) missingFields.push('Database Name');
    if (missingFields.length > 0) {
      showToast('error', `${missingFields.join(', ')} ${missingFields.length === 1 ? 'is' : 'are'} required`);
      return;
    }

    try {
      const payload = {
        db_type: mysqlConfig.db_type || 'mysql',
        host: mysqlConfig.host,
        port: mysqlConfig.port ? Number(mysqlConfig.port) : (isSqlServer ? 1433 : 3306),
        username: mysqlConfig.username || '',
        password: mysqlConfig.password || '',
        database_name: mysqlConfig.database
      };

      await axios.post(`${API_URL}/mysql/config`, payload);
      showToast('success', 'Database Connection Saved Successfully!');
      setIsMysqlModalOpen(false);
    } catch (err) {
      showToast('error', err.response?.data?.detail || 'Failed to save Database Connection');
    }
  };

  const handleSendRequest = async (e) => {
    if (e) e.preventDefault();

    const missingConn = [];
    if (!connectionName || !connectionName.trim()) missingConn.push('Connection Name');
    if (!String(host || '').trim()) missingConn.push('Tally Host');
    if (!String(port || '').trim()) missingConn.push('Tally Port');
    if (!companyName || !companyName.trim()) missingConn.push('Company Name');
    if (!reportName || !reportName.trim()) missingConn.push('Report Name');
    if (missingConn.length > 0) {
      showToast('error', `${missingConn.join(', ')} ${missingConn.length === 1 ? 'is' : 'are'} required`);
      return;
    }

    if (connectionState !== 'connected') {
      showToast('error', 'Please click "Validate Connection" to verify Tally connection first.');
      return;
    }

    const isSqlServer = mysqlConfig.db_type === 'sqlserver';
    const missingFields = [];
    if (!mysqlConfig.host?.trim()) missingFields.push('DB Host');
    if (!String(mysqlConfig.port || '').trim()) missingFields.push('DB Port');
    if (!isSqlServer && !mysqlConfig.username?.trim()) missingFields.push('DB Username');
    if (!mysqlConfig.database?.trim()) missingFields.push('Database Name');
    if (missingFields.length > 0) {
      showToast('error', `${missingFields.join(', ')} ${missingFields.length === 1 ? 'is' : 'are'} required`);
      return;
    }

    if (mysqlConnectionState !== 'connected') {
      showToast('error', 'Please click "Validate Database" to verify database connection first.');
      return;
    }

    setShowPassword(false);
    setIsModalOpen(false);

    try {
      let parsedFilters = null;
      if (dynamicFiltersStr && dynamicFiltersStr.trim()) {
        try {
          parsedFilters = JSON.parse(dynamicFiltersStr);
        } catch (e) {
          showToast('error', 'Dynamic Filters must be valid JSON');
          return;
        }
      }

      const isSqlSrv = mysqlConfig.db_type === 'sqlserver';
      const payload = {
        connection_name: connectionName,
        tally_host: host,
        tally_port: port,
        company_name: companyName,
        report_name: reportName,
        file_format: fileFormat,
        individual_entity: individualEntity,
        request_xml: customRequest,
        scheduler_timing: isSchedulerActive
          ? (schedulerInterval === 'daily' ? `daily:${schedulerTime || '13:00'}` : schedulerInterval)
          : 'inactive',
        dynamic_filters: parsedFilters,
        database_name: mysqlConfig.database,
        db_type: mysqlConfig.db_type || 'mysql',
        db_host: mysqlConfig.host,
        db_port: mysqlConfig.port ? Number(mysqlConfig.port) : (isSqlSrv ? 1433 : 3306),
        db_username: mysqlConfig.username || '',
        db_password: mysqlConfig.password || '',
        individual_entity: individualEntity,
        primary_table: individualEntity === 'Yes' ? 'Yes' : primaryTable,
        primary_connection_name: (individualEntity === 'No' && primaryTable === 'No') ? primaryConnectionName : null
      };

      // Save Target Database Config first
      const mysqlPayload = {
        db_type: mysqlConfig.db_type || 'mysql',
        host: mysqlConfig.host,
        port: Number(mysqlConfig.port),
        username: mysqlConfig.username,
        password: mysqlConfig.password,
        database_name: mysqlConfig.database
      };
      await axios.post(`${API_URL}/mysql/config`, mysqlPayload);

      if (isEditMode) {
        await axios.put(`${API_URL}/config/${connectionName}`, payload);
      } else {
        await axios.post(`${API_URL}/config`, payload);
      }
      showToast('success', isEditMode ? 'Updated Successfully' : 'Saved Successfully');
      setHistoryRefreshKey(prev => prev + 1);

      // Immediately select connection and start sync
      setSelectedConnectionName(connectionName);
      setHasConfig(true);
      setBaselineTally({ host, port });
      setConnectionState('connected');
      fetchConfig();
      if (!isEditMode) {
        runAutoTest(connectionName, host, port, customRequest);
      } else {
        setIsModalOpen(false);
      }

    } catch (err) {
      showToast('error', err.response?.data?.detail || 'Operation Failed');
    }
  };

  const runAutoTest = async (testName, testHost, testPort, testXml) => {
    setIsSendingRequest(true);
    setStatus(null);
    setResponsePayload('');

    try {
      const res = await axios.post(`${API_URL}/sync/start`, {
        connection_name: testName,
        tally_host: testHost,
        tally_port: testPort,
        request_xml: testXml
      });

      const logId = res.data.log_id;
      if (logId) {
        setResponsePayload(`Sync initiated in background... Please wait...`);
        showToast('success', 'Sync Started in Background');
        // Refresh table immediately so this connection shows "In Progress..." right away
        setHistoryRefreshKey(prev => prev + 1);

        const pollProgress = async () => {
          try {
            const progressRes = await axios.get(`${API_URL}/sync/progress/${logId}`);
            if (progressRes.data.status === 'IN_PROGRESS') {
              if (progressRes.data.message) {
                setResponsePayload(progressRes.data.message);
              }
              setTimeout(pollProgress, 2000);
            } else {
              if (progressRes.data.status === 'SUCCESS') {
                showToast('success', 'Sync Completed Successfully!');
                setResponsePayload('Successfully completed');
              } else {
                showToast('error', 'Sync Failed');
                let errMsg = progressRes.data.message || 'Unknown error';
                if (typeof errMsg === 'string' && errMsg.trim().startsWith('{')) {
                  try {
                    const parsed = JSON.parse(errMsg);
                    if (parsed?.sync?.error) errMsg = parsed.sync.error;
                  } catch { }
                }
                setResponsePayload(`ERROR: ${errMsg}`);
              }
              setHistoryRefreshKey(prev => prev + 1);
              setIsSendingRequest(false);
            }
          } catch (e) {
            console.error("Polling error", e);
            showToast('error', 'Error checking sync status');
            setIsSendingRequest(false);
          }
        };

        setTimeout(pollProgress, 2000);
        return; // Exit early, polling will handle the rest
      } else {
        setResponsePayload(res.data.response_xml || 'Request successful.');
        setHistoryRefreshKey(prev => prev + 1);
        setIsSendingRequest(false);
      }
    } catch (err) {
      setResponsePayload(`ERROR: ${err.response?.data?.detail || 'Request failed.'}`);
      showToast('error', 'Sync Failed');
      setIsSendingRequest(false);
    }
  };

  const getRequestResponseLayout = (isReadOnly, isEditMode) => (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', flex: 1, minHeight: '95px', height: 'auto' }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', alignItems: 'center' }}>
          <label style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--accent-color)' }}>Request XML:</label>
        </div>
        <textarea
          style={{
            flex: 1,
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            padding: isReadOnly ? '10px 12px' : '12px',
            fontFamily: 'monospace',
            color: 'var(--text-primary)',
            resize: 'vertical',
            minHeight: isReadOnly ? '90px' : '155px'
          }}
          value={customRequest}
          readOnly={isReadOnly}
          onChange={e => setCustomRequest(e.target.value)}
          placeholder={`<ENVELOPE>\n  <HEADER>\n    <VERSION>1</VERSION>\n    <TALLYREQUEST>EXPORT</TALLYREQUEST>\n    <TYPE>DATA</TYPE>\n    <ID>VCHLEVEL</ID>\n  </HEADER>\n  <BODY>\n    <DESC>\n        <STATICVARIABLES>\n            <SVEXPORTFORMAT>XML</SVEXPORTFORMAT>\n            <SVCURRENTCOMPANY>{COMPANY_NAME}</SVCURRENTCOMPANY>\n            <VARALTERID>{LAST_ALTER_ID}</VARALTERID>
            <VARALTERIDEND>{END_ALTER_ID}</VARALTERIDEND>\n        </STATICVARIABLES>\n    </DESC>\n  </BODY>\n</ENVELOPE>`}
        />
        {!isReadOnly && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ padding: '8px 16px', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '8px' }}
                disabled={isSendingRequest}
              >
                {isSendingRequest ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    {isEditMode ? 'Updating...' : 'Sending...'}
                  </>
                ) : (isEditMode ? 'Update Configuration' : 'Send Request')}
              </button>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <label style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--accent-color)' }}>Response:</label>
        </div>

        <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column' }}>
          <textarea
            style={{
              flex: 1,
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              padding: '16px',
              fontFamily: 'monospace',
              color: 'var(--text-primary)',
              resize: 'none'
            }}
            readOnly
            value={isReadOnly ? responsePayload : ''}
          />
        </div>
      </div>
    </div>
  );

  const handleMysqlChange = (field, value) => {
    const updated = { ...mysqlConfig, [field]: value };
    setMysqlConfig(updated);
    if (isMysqlConfigMatchingExisting(updated)) {
      setMysqlConnectionState('connected');
    } else {
      setMysqlConnectionState('unknown');
    }
  };

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', paddingBottom: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h1 className="page-title" style={{ margin: 0 }}>Connector Configuration</h1>
        </div>
        <div style={{ position: 'relative' }}>
          <button
            className="btn btn-primary"
            disabled={isAnySyncRunning || isSendingRequest}
            title={(isAnySyncRunning || isSendingRequest) ? "A sync is currently in progress. Please wait until it finishes." : "Add Connector"}
            style={{
              opacity: (isAnySyncRunning || isSendingRequest) ? 0.6 : 1,
              cursor: (isAnySyncRunning || isSendingRequest) ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
            onClick={() => {
              if (isAnySyncRunning || isSendingRequest) return;
              setConnectionName('');
              setReportName('');
              setFileFormat('XML');
              setIsSchedulerActive(false);
              setSchedulerInterval('5');
              setIsEditMode(false);
              setIsDbCustomized(false);

              let currentHost = 'localhost';
              let currentPort = 9000;
              let isCopied = false;
              let retainedCompany = '';
              let initialConfig;

              if (allConfigs && allConfigs.length > 0) {
                // Subsequent Add: retain previous connection and database credentials
                const lastCfg = allConfigs[0];
                currentHost = lastCfg.tally_host || 'localhost';
                currentPort = lastCfg.tally_port || 9000;
                retainedCompany = lastCfg.company_name || '';
                isCopied = true;

                const lastDbType = lastCfg.db_type || 'mysql';
                initialConfig = {
                  db_type: lastDbType,
                  host: lastCfg.db_host || 'localhost',
                  port: lastCfg.db_port || (lastDbType === 'sqlserver' ? 1433 : 3306),
                  username: lastCfg.db_username !== undefined && lastCfg.db_username !== null ? lastCfg.db_username : (lastDbType === 'sqlserver' ? '' : 'root'),
                  password: lastCfg.db_password || '',
                  database: lastCfg.database_name || ''
                };
                setMysqlConfig(initialConfig);
                setBaselineMysql(initialConfig);
                if (initialConfig.database && (lastDbType === 'sqlserver' || initialConfig.username)) {
                  setMysqlConnectionState('connected');
                } else {
                  setMysqlConnectionState('unknown');
                }
                setIsDbCustomized(Boolean(initialConfig.database));
              } else {
                // First Time: completely clean initial state with defaults and blank password/database
                currentHost = 'localhost';
                currentPort = 9000;
                retainedCompany = '';
                isCopied = false;

                initialConfig = {
                  db_type: 'mysql',
                  host: 'localhost',
                  port: 3306,
                  username: 'root',
                  password: '',
                  database: ''
                };
                setMysqlConfig(initialConfig);
                setBaselineMysql(null);
                setMysqlConnectionState('unknown');
                setIsDbCustomized(false);
              }

              setCompanyName(retainedCompany);
              setHost(currentHost);
              setPort(currentPort);
              setBaselineTally(isCopied ? { host: currentHost, port: currentPort } : null);
              setConnectionState(isCopied ? 'connected' : 'unknown');
              setCustomRequest(`<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>EXPORT</TALLYREQUEST>
    <TYPE>DATA</TYPE>
    <ID>VCHLEVEL</ID>
  </HEADER>
  <BODY>
    <DESC>
        <STATICVARIABLES>
            <SVEXPORTFORMAT>XML</SVEXPORTFORMAT>
            <SVCURRENTCOMPANY>{COMPANY_NAME}</SVCURRENTCOMPANY>
            <VARALTERID>{LAST_ALTER_ID}</VARALTERID>
            <VARALTERIDEND>{END_ALTER_ID}</VARALTERIDEND>
        </STATICVARIABLES>
    </DESC>
  </BODY>
</ENVELOPE>`);
              setSyncStatus(null);
              setSyncProgress(0);

              setShowPassword(false);
              setIsModalOpen(true);
            }}
          >
            Add Connector
          </button>
        </div>
      </div>

      {hasConfig ? (
        <>
          <div style={{ backgroundColor: 'var(--bg-panel)', padding: '14px 16px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <h3 style={{ margin: 0 }}>Active Connection</h3>
              <div>
                {connectionState === 'connected' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600, color: 'var(--success)' }}>
                    <span className="blink-dot" style={{ backgroundColor: 'var(--success)' }}></span> Connected
                  </div>
                )}
                {connectionState === 'disconnected' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600, color: 'var(--danger)' }}>
                    <span className="blink-dot" style={{ backgroundColor: 'var(--danger)' }}></span> Disconnected
                  </div>
                )}
              </div>
            </div>
            <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-color)' }}>
              {getRequestResponseLayout(true, false)}
            </div>
          </div>


        </>
      ) : (
        <div style={{ backgroundColor: 'var(--bg-panel)', textAlign: 'center', padding: '32px 24px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
          <Server size={48} style={{ color: 'var(--text-secondary)', marginBottom: '16px', display: 'inline-block' }} />
          <h3 style={{ marginBottom: '8px', marginTop: 0 }}>No Connector Configured</h3>
          <p style={{ color: 'var(--text-secondary)' }}>Add a new connection to start syncing data from Tally.</p>
        </div>
      )}

      <div style={{ marginTop: '16px' }}>
        <ConnectorHistory
          isEmbedded={true}
          onConfigUpdated={triggerAutoTest}
          onRunManualSync={triggerAutoTest}
          onEditConnection={handleEditConnection}
          onSyncStateChange={setIsAnySyncRunning}
          refreshTrigger={historyRefreshKey}
        />
      </div>

      {isModalOpen && (
        <div className="modal-overlay">
          <form className="modal-content" style={{ width: '1100px', maxWidth: '95%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }} onSubmit={handleSendRequest}>
            {/* Header - Fixed */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 24px 12px 24px', borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', zIndex: 10 }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{isEditMode ? 'Edit Connector Configuration' : 'Add New Connector'}</h2>
              <button type="button" className="btn" style={{ background: 'transparent', padding: '8px', color: 'var(--text-secondary)' }} onClick={() => setIsModalOpen(false)}>
                <XCircle size={24} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div style={{ padding: '16px 24px', overflowY: 'auto', flex: 1 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Connection Name <span style={{ color: 'var(--danger)' }}>*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    value={connectionName}
                    onChange={e => setConnectionName(e.target.value)}
                    style={{ backgroundColor: 'var(--bg-panel)' }}
                    placeholder="e.g. Unique Ledger Sync"
                    disabled={isEditMode}
                  />
                  {!isEditMode && connectionName.trim() && allConfigs.some(c => (c.connection_name || '').trim().toLowerCase() === connectionName.trim().toLowerCase()) && (
                    <span style={{ fontSize: '0.78rem', color: 'var(--danger)', fontWeight: 500 }}>
                      Connection Name already exists. Please use a different name.
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: '200px' }}>
                    <label style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px', display: 'block' }}>Host</label>
                    <input
                      type="text"
                      className="form-input"
                      value={host}
                      onChange={e => {
                        const newHost = e.target.value;
                        setHost(newHost);
                        if (baselineTally && newHost === baselineTally.host && Number(port) === Number(baselineTally.port)) {
                          setConnectionState('connected');
                        } else {
                          setConnectionState('unknown');
                        }
                      }}
                      style={{ height: '44px', backgroundColor: 'var(--bg-panel)' }}
                      placeholder="localhost"
                    />
                  </div>
                  <div style={{ width: '150px' }}>
                    <label style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px', display: 'block' }}>Port</label>
                    <input
                      type="number"
                      className="form-input"
                      value={port}
                      onChange={e => {
                        const newPort = e.target.value === '' ? '' : Number(e.target.value);
                        setPort(newPort);
                        if (baselineTally && host === baselineTally.host && Number(newPort) === Number(baselineTally.port)) {
                          setConnectionState('connected');
                        } else {
                          setConnectionState('unknown');
                        }
                      }}
                      style={{ height: '44px', backgroundColor: 'var(--bg-panel)' }}
                      placeholder="9000"
                    />
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={handleValidateConnection}
                      className="btn btn-primary"
                      style={{
                        height: '44px',
                        padding: '0 24px',
                        backgroundColor: connectionState === 'connected' ? 'var(--success)' : '',
                        borderColor: connectionState === 'connected' ? 'var(--success)' : '',
                        display: 'flex',
                        gap: '8px',
                        alignItems: 'center'
                      }}
                      disabled={isValidating || connectionState === 'connected'}
                    >
                      {isValidating && <Loader2 size={16} className="spin" />}
                      {!isValidating && connectionState === 'connected' && <CheckCircle size={16} />}
                      {isValidating ? 'Validating...' : (connectionState === 'connected' ? 'Validated' : 'Validate Connection ↗')}
                    </button>
                  </div>
                  <div style={{ width: '220px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ height: '20px' }}></div>
                    <label style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-secondary)', margin: 0 }}>Payload Format</label>
                    <select
                      value={fileFormat}
                      onChange={e => setFileFormat(e.target.value)}
                      className="form-input"
                      style={{ height: '44px', backgroundColor: 'var(--bg-panel)' }}
                    >
                      <option value="XML">XML</option>
                      <option value="JSON">JSON</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.2fr 0.8fr 1.5fr', gap: '16px', marginBottom: '8px' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Company Name</label>
                    <input className="form-input" value={companyName} onChange={e => setCompanyName(e.target.value)} style={{ backgroundColor: 'var(--bg-panel)', height: '44px' }} placeholder="e.g. Acme Corp" />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Report Name</label>
                    <input className="form-input" value={reportName} onChange={e => setReportName(e.target.value)} style={{ backgroundColor: 'var(--bg-panel)', height: '44px' }} placeholder="e.g. Trial Balance" />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Individual Entity</label>
                    <select
                      value={individualEntity ? 'yes' : 'no'}
                      onChange={e => setIndividualEntity(e.target.value === 'yes')}
                      className="form-input"
                      style={{ backgroundColor: 'var(--bg-panel)', height: '44px' }}
                    >
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  </div>

                  {/* Auto Sync Scheduler inline */}
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <label className="form-label" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Clock size={15} style={{ color: isSchedulerActive ? 'var(--success)' : 'var(--text-secondary)' }} />
                        Auto Sync Scheduler
                      </label>
                      {isSchedulerActive && (
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span className="blink-dot" style={{ backgroundColor: 'var(--success)', width: '6px', height: '6px' }}></span>
                          Active
                        </span>
                      )}
                    </div>

                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      height: '44px',
                      backgroundColor: 'var(--bg-panel)',
                      border: isSchedulerActive ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid var(--border-color)',
                      borderRadius: '6px',
                      padding: '4px 8px',
                      transition: 'all 0.2s ease'
                    }}>
                      {/* Animated Toggle Switch */}
                      <div
                        role="switch"
                        aria-checked={isSchedulerActive}
                        tabIndex={0}
                        onClick={() => setIsSchedulerActive(!isSchedulerActive)}
                        onKeyDown={(e) => {
                          if (e.key === ' ' || e.key === 'Enter') {
                            e.preventDefault();
                            setIsSchedulerActive(!isSchedulerActive);
                          }
                        }}
                        style={{
                          width: '42px',
                          height: '24px',
                          backgroundColor: isSchedulerActive ? 'var(--success)' : 'rgba(156, 163, 175, 0.25)',
                          borderRadius: '24px',
                          padding: '2px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          transition: 'all 0.25s ease',
                          flexShrink: 0,
                          border: isSchedulerActive ? '1px solid rgba(16, 185, 129, 0.6)' : '1px solid rgba(156, 163, 175, 0.4)',
                          boxShadow: isSchedulerActive ? '0 0 8px rgba(16, 185, 129, 0.35)' : 'none',
                          outline: 'none'
                        }}
                        title={isSchedulerActive ? 'Click to Turn OFF Auto Sync' : 'Click to Turn ON Auto Sync'}
                      >
                        <div
                          style={{
                            width: '18px',
                            height: '18px',
                            backgroundColor: '#ffffff',
                            borderRadius: '50%',
                            transform: isSchedulerActive ? 'translateX(18px)' : 'translateX(0px)',
                            transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.3)'
                          }}
                        />
                      </div>
                      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: isSchedulerActive ? 'var(--success)' : 'var(--text-secondary)', minWidth: '32px' }}>
                        {isSchedulerActive ? 'ON' : 'OFF'}
                      </span>

                      {isSchedulerActive ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1 }}>
                          <select
                            value={schedulerInterval}
                            onChange={e => {
                              const val = e.target.value;
                              setSchedulerInterval(val);
                              if (val === 'daily') {
                                const now = new Date();
                                const hh = String(now.getHours()).padStart(2, '0');
                                const mm = String(now.getMinutes()).padStart(2, '0');
                                setSchedulerTime(`${hh}:${mm}`);
                              }
                            }}
                            className="form-input"
                            style={{
                              flex: 1,
                              height: '34px',
                              padding: '0 6px',
                              fontSize: '0.825rem',
                              backgroundColor: 'var(--bg-secondary)',
                              color: 'var(--text-primary)',
                              cursor: 'pointer',
                              borderRadius: '6px',
                              border: '1px solid rgba(255, 255, 255, 0.1)'
                            }}
                            title="Sync Frequency"
                          >
                            <option value="5" style={{ color: '#000', backgroundColor: '#fff' }}>every 5 mins</option>
                            <option value="15" style={{ color: '#000', backgroundColor: '#fff' }}>every 15 mins</option>
                            <option value="30" style={{ color: '#000', backgroundColor: '#fff' }}>every 30 mins</option>
                            <option value="60" style={{ color: '#000', backgroundColor: '#fff' }}>every 1 hour</option>
                            <option value="daily" style={{ color: '#000', backgroundColor: '#fff' }}>Daily</option>
                          </select>
                          {schedulerInterval === 'daily' && (
                            <input
                              type="time"
                              value={schedulerTime}
                              onChange={e => setSchedulerTime(e.target.value)}
                              className="form-input"
                              style={{
                                width: '110px',
                                height: '34px',
                                padding: '0 6px',
                                fontSize: '0.825rem',
                                backgroundColor: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                borderRadius: '6px',
                                border: '1px solid rgba(255, 255, 255, 0.1)'
                              }}
                              title="Daily Sync Time"
                            />
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontStyle: 'italic', paddingLeft: '4px' }}>
                          Manual sync only
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Individual Entity / Primary Table / Primary Connection Name */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '16px', marginTop: '12px', marginBottom: '8px' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Individual Entity</label>
                    <select
                      value={individualEntity}
                      onChange={e => {
                        const val = e.target.value;
                        setIndividualEntity(val);
                        if (val === 'Yes') {
                          setPrimaryTable('Yes');
                          setPrimaryConnectionName('');
                        }
                      }}
                      className="form-input"
                      style={{ height: '44px', backgroundColor: 'var(--bg-panel)' }}
                    >
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </div>

                  {individualEntity === 'No' && (
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Primary Table</label>
                      <select
                        value={primaryTable}
                        onChange={e => {
                          const val = e.target.value;
                          setPrimaryTable(val);
                          if (val === 'Yes') setPrimaryConnectionName('');
                        }}
                        className="form-input"
                        style={{ height: '44px', backgroundColor: 'var(--bg-panel)' }}
                      >
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                      </select>
                    </div>
                  )}

                  {individualEntity === 'No' && primaryTable === 'No' && (
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Primary Connection Name</label>
                      <select
                        value={primaryConnectionName}
                        onChange={e => setPrimaryConnectionName(e.target.value)}
                        className="form-input"
                        style={{ height: '44px', backgroundColor: 'var(--bg-panel)' }}
                      >
                        <option value="">-- Select Primary Connection --</option>
                        {allConfigs
                          .filter(c => c.connection_name !== connectionName)
                          .map(c => (
                            <option key={c.connection_name} value={c.connection_name}>
                              {c.connection_name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '16px', marginBottom: '16px' }}>
                {getRequestResponseLayout(false, isEditMode)}
              </div>

              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '16px', marginBottom: '20px' }}>
                <h3 style={{ margin: '0 0 16px 0', fontSize: '1.1rem' }}>Target Database Configuration</h3>

                {/* Row 1: DB Type, Host, Port, Username */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Database Type</label>
                    <select
                      className="form-input"
                      value={mysqlConfig.db_type || 'mysql'}
                      onChange={e => {
                        const newType = e.target.value;
                        setIsDbCustomized(true);

                        // When switching Database Type, completely clean password, database name, and reset validation
                        const cleanConfig = {
                          db_type: newType,
                          host: 'localhost',
                          port: newType === 'sqlserver' ? 1433 : 3306,
                          username: newType === 'sqlserver' ? '' : 'root',
                          password: '',
                          database: ''
                        };
                        setMysqlConfig(cleanConfig);
                        setBaselineMysql(null);
                        setMysqlConnectionState('unknown');
                        setShowPassword(false);
                      }}
                      style={{ backgroundColor: 'var(--bg-panel)', height: '44px' }}
                    >
                      <option value="mysql">MySQL</option>
                      <option value="sqlserver">SQL Server (MSSQL)</option>
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">{mysqlConfig.db_type === 'sqlserver' ? 'SQL Server Host' : 'MySQL Host'}</label>
                    <input
                      type="text"
                      className="form-input"
                      value={mysqlConfig.host}
                      onChange={e => handleMysqlChange('host', e.target.value)}
                      style={{ backgroundColor: 'var(--bg-panel)' }}
                      placeholder={mysqlConfig.db_type === 'sqlserver' ? 'e.g. localhost or localhost\\SQLEXPRESS' : 'e.g. localhost'}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Port</label>
                    <input
                      type="number"
                      className="form-input"
                      value={mysqlConfig.port}
                      onChange={e => handleMysqlChange('port', e.target.value === '' ? '' : Number(e.target.value))}
                      style={{ backgroundColor: 'var(--bg-panel)' }}
                      placeholder={mysqlConfig.db_type === 'sqlserver' ? 'e.g. 1433' : 'e.g. 3306'}
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">
                      Username {mysqlConfig.db_type === 'sqlserver' && <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>(Optional)</span>}
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={mysqlConfig.username}
                      onChange={e => handleMysqlChange('username', e.target.value)}
                      style={{ backgroundColor: 'var(--bg-panel)' }}
                      placeholder={mysqlConfig.db_type === 'sqlserver' ? 'Leave blank for Windows Auth, or sa' : 'e.g. root'}
                    />
                  </div>
                </div>

                {/* Row 2: Password, Database Name (Wider), Validate Button */}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 1fr) minmax(320px, 2.5fr) minmax(180px, auto)', gap: '16px', marginTop: '16px' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">
                      Password {mysqlConfig.db_type === 'sqlserver' && <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>(Optional)</span>}
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type={showPassword ? "text" : "password"}
                        className="form-input"
                        value={mysqlConfig.password}
                        onChange={e => handleMysqlChange('password', e.target.value)}
                        style={{ backgroundColor: 'var(--bg-panel)', paddingRight: '40px' }}
                        placeholder={mysqlConfig.db_type === 'sqlserver' ? 'Leave blank for Windows Auth' : 'Enter password'}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">
                      Database Name <span style={{ color: 'var(--danger)' }}>*</span>
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={mysqlConfig.database}
                      onChange={e => {
                        setIsDbCustomized(true);
                        handleMysqlChange('database', e.target.value);
                      }}
                      style={{
                        backgroundColor: 'var(--bg-panel)',
                        height: '44px',
                        fontFamily: 'monospace',
                        fontWeight: 500
                      }}
                      placeholder="Enter database name"
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-start', paddingTop: '28px', marginBottom: 0 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleValidateMysqlConnection}
                      disabled={isMysqlValidating || (mysqlConnectionState === 'connected' && Boolean(mysqlConfig.database))}
                      style={{
                        width: '100%',
                        minWidth: '180px',
                        height: '44px',
                        display: 'flex',
                        gap: '8px',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: (mysqlConnectionState === 'connected' && Boolean(mysqlConfig.database)) ? 'var(--success)' : '',
                        borderColor: (mysqlConnectionState === 'connected' && Boolean(mysqlConfig.database)) ? 'var(--success)' : ''
                      }}
                    >
                      {isMysqlValidating && <Loader2 size={16} className="spin" />}
                      {!isMysqlValidating && (mysqlConnectionState === 'connected' && Boolean(mysqlConfig.database)) && <CheckCircle size={16} />}
                      {isMysqlValidating ? 'Validating...' : ((mysqlConnectionState === 'connected' && Boolean(mysqlConfig.database)) ? 'Database Validated' : 'Validate Database ↗')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {status && (
        <div className={`toast ${isHidingToast ? 'hiding' : ''}`} style={{
          backgroundColor: status.type === 'success' ? 'var(--bg-panel)' : 'var(--bg-panel)',
          color: status.type === 'success' ? 'var(--success)' : 'var(--danger)',
          borderLeft: `4px solid ${status.type === 'success' ? 'var(--success)' : 'var(--danger)'}`,
          position: 'fixed',
          top: '24px',
          right: '24px',
          zIndex: 9999,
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
    </div>
  );
};

export default Connector;
