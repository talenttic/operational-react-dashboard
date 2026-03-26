import React, { useState, useEffect } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { Link } from "react-router-dom";

interface PolicyRule {
  id: string;
  name: string;
  description: string;
  status: "active" | "inactive" | "archived";
  conditions: Record<string, any>;
  actions: string[];
  priority: number;
  createdAt: string;
  updatedAt: string;
}

interface PolicyEvaluation {
  id: string;
  ruleId: string;
  resourceType: string;
  resourceId: string;
  action: string;
  subjectId: string;
  evaluationResult: "allow" | "deny" | "audit";
  evaluationDetails: Record<string, any>;
  createdAt: string;
}

interface PolicyViolation {
  id: string;
  evaluationId: string;
  violationType: string;
  violationDetails: Record<string, any>;
  severity: "low" | "medium" | "high" | "critical";
  remediation: Record<string, any> | null;
  createdAt: string;
}

interface PolicyGate {
  id: string;
  name: string;
  description: string;
  gateType: "pre-deployment" | "post-deployment" | "runtime";
  rules: string[];
  status: "active" | "inactive" | "archived";
  createdAt: string;
  updatedAt: string;
}

interface PolicyGateEvaluation {
  id: string;
  gateId: string;
  evaluationContext: Record<string, any>;
  overallResult: "pass" | "fail" | "partial";
  evaluationDetails: Record<string, any>[];
  createdAt: string;
}

interface PolicyEvaluationResult {
  evaluations: PolicyEvaluation[];
  violations: PolicyViolation[];
  overallResult: "allow" | "deny" | "audit";
}

export const PolicyEnginePage: React.FC = () => {
  const [rules, setRules] = useState<PolicyRule[]>([]);
  const [evaluations, setEvaluations] = useState<PolicyEvaluation[]>([]);
  const [violations, setViolations] = useState<PolicyViolation[]>([]);
  const [gates, setGates] = useState<PolicyGate[]>([]);
  const [gateEvaluations, setGateEvaluations] = useState<PolicyGateEvaluation[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("rules");
  const [showCreateRule, setShowCreateRule] = useState(false);
  const [showCreateGate, setShowCreateGate] = useState(false);
  const [showEvaluatePolicy, setShowEvaluatePolicy] = useState(false);
  const [selectedRule, setSelectedRule] = useState<PolicyRule | null>(null);
  const [selectedGate, setSelectedGate] = useState<PolicyGate | null>(null);
  const [evaluationResult, setEvaluationResult] = useState<PolicyEvaluationResult | null>(null);

  const fetchRules = async () => {
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/plugin/policy-engine/rules`);
      if (!response.ok) {
        throw new Error(`Failed to fetch rules (${response.status})`);
      }
      const data = await response.json();
      setRules(data.data || []);
    } catch (error) {
      console.error("Failed to fetch rules", error);
      alert("Failed to load policy rules");
    } finally {
      setLoading(false);
    }
  };

  const fetchEvaluations = async () => {
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/plugin/policy-engine/evaluations`);
      if (!response.ok) {
        throw new Error(`Failed to fetch evaluations (${response.status})`);
      }
      const data = await response.json();
      setEvaluations(data.data || []);
    } catch (error) {
      console.error("Failed to fetch evaluations", error);
      alert("Failed to load policy evaluations");
    } finally {
      setLoading(false);
    }
  };

  const fetchViolations = async () => {
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/plugin/policy-engine/violations`);
      if (!response.ok) {
        throw new Error(`Failed to fetch violations (${response.status})`);
      }
      const data = await response.json();
      setViolations(data.data || []);
    } catch (error) {
      console.error("Failed to fetch violations", error);
      alert("Failed to load policy violations");
    } finally {
      setLoading(false);
    }
  };

  const fetchGates = async () => {
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/plugin/policy-engine/gates`);
      if (!response.ok) {
        throw new Error(`Failed to fetch gates (${response.status})`);
      }
      const data = await response.json();
      setGates(data.data || []);
    } catch (error) {
      console.error("Failed to fetch gates", error);
      alert("Failed to load policy gates");
    } finally {
      setLoading(false);
    }
  };

  const fetchGateEvaluations = async () => {
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/plugin/policy-engine/gate-evaluations`);
      if (!response.ok) {
        throw new Error(`Failed to fetch gate evaluations (${response.status})`);
      }
      const data = await response.json();
      setGateEvaluations(data.data || []);
    } catch (error) {
      console.error("Failed to fetch gate evaluations", error);
      alert("Failed to load gate evaluations");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
    fetchEvaluations();
    fetchViolations();
    fetchGates();
    fetchGateEvaluations();
  }, []);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    
    const ruleData = {
      name: formData.get("name") as string,
      description: formData.get("description") as string,
      conditions: formData.get("conditions") as string,
      actions: formData.get("actions") as string,
      priority: parseInt(formData.get("priority") as string),
    };

    try {
      const response = await apiFetch(`${API_URL}/plugin/policy-engine/rules`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...ruleData,
          conditions: JSON.parse(ruleData.conditions),
          actions: ruleData.actions.split(",").map(a => a.trim()),
        }),
      });

      if (!response.ok) {
        throw new Error(`Failed to create rule (${response.status})`);
      }

      alert("Policy rule created successfully");
      setShowCreateRule(false);
      fetchRules();
    } catch (error) {
      console.error("Failed to create rule", error);
      alert("Failed to create policy rule");
    }
  };

  const handleCreateGate = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    
    const gateData = {
      name: formData.get("name") as string,
      description: formData.get("description") as string,
      gateType: formData.get("gateType") as string,
      rules: formData.get("rules") as string,
    };

    try {
      const response = await apiFetch(`${API_URL}/plugin/policy-engine/gates`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...gateData,
          rules: gateData.rules.split(",").map(r => r.trim()),
        }),
      });

      if (!response.ok) {
        throw new Error(`Failed to create gate (${response.status})`);
      }

      alert("Policy gate created successfully");
      setShowCreateGate(false);
      fetchGates();
    } catch (error) {
      console.error("Failed to create gate", error);
      alert("Failed to create policy gate");
    }
  };

  const handleEvaluatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    
    const evaluationData = {
      resourceType: formData.get("resourceType") as string,
      resourceId: formData.get("resourceId") as string,
      action: formData.get("action") as string,
      subjectId: formData.get("subjectId") as string,
    };

    try {
      const response = await apiFetch(`${API_URL}/plugin/policy-engine/evaluate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(evaluationData),
      });

      if (!response.ok) {
        throw new Error(`Failed to evaluate policy (${response.status})`);
      }

      const result = await response.json();
      setEvaluationResult(result.data);
      setShowEvaluatePolicy(false);
      fetchEvaluations();
      fetchViolations();
    } catch (error) {
      console.error("Failed to evaluate policy", error);
      alert("Failed to evaluate policy");
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
      case "allow":
      case "pass":
        return "bg-green-100 text-green-800";
      case "inactive":
      case "audit":
      case "partial":
        return "bg-yellow-100 text-yellow-800";
      case "archived":
      case "deny":
      case "fail":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "low":
        return "bg-blue-100 text-blue-800";
      case "medium":
        return "bg-yellow-100 text-yellow-800";
      case "high":
        return "bg-orange-100 text-orange-800";
      case "critical":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Policy Engine</h1>
          <p className="text-muted-foreground">Manage policy rules, gates, and evaluations</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowCreateRule(true)}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
          >
            Create Rule
          </button>
          <button
            onClick={() => setShowCreateGate(true)}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
          >
            Create Gate
          </button>
          <button
            onClick={() => setShowEvaluatePolicy(true)}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
          >
            Evaluate Policy
          </button>
        </div>
      </div>

      <div className="space-y-6">
        {/* Rules Tab */}
        {activeTab === "rules" && (
          <SurfaceCard className="p-6">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Name
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Description
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Priority
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
                  {rules.map((rule) => (
                    <tr key={rule.id}>
                      <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white">
                        {rule.name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {rule.description}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(rule.status)}`}>
                          {rule.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {rule.priority}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                        <button
                          onClick={() => setSelectedRule(rule)}
                          className="text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        )}

        {/* Evaluations Tab */}
        {activeTab === "evaluations" && (
          <SurfaceCard className="p-6">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Resource
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Action
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Subject
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Result
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Created
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
                  {evaluations.map((evaluation) => (
                    <tr key={evaluation.id}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div>
                          <div className="font-medium text-gray-900 dark:text-white">{evaluation.resourceType}</div>
                          <div className="text-sm text-gray-500 dark:text-gray-400">{evaluation.resourceId}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {evaluation.action}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {evaluation.subjectId}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(evaluation.evaluationResult)}`}>
                          {evaluation.evaluationResult}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {new Date(evaluation.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        )}

        {/* Violations Tab */}
        {activeTab === "violations" && (
          <SurfaceCard className="p-6">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Violation Type
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Severity
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Evaluation
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Created
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
                  {violations.map((violation) => (
                    <tr key={violation.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {violation.violationType}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getSeverityColor(violation.severity)}`}>
                          {violation.severity}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {violation.evaluationId}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {new Date(violation.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        )}

        {/* Gates Tab */}
        {activeTab === "gates" && (
          <SurfaceCard className="p-6">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Name
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Type
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Rules
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
                  {gates.map((gate) => (
                    <tr key={gate.id}>
                      <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white">
                        {gate.name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {gate.gateType}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(gate.status)}`}>
                          {gate.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        <div className="flex flex-wrap gap-1">
                          {gate.rules.map((ruleId) => (
                            <span key={ruleId} className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200">
                              {ruleId}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                        <button
                          onClick={() => setSelectedGate(gate)}
                          className="text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        )}

        {/* Gate Evaluations Tab */}
        {activeTab === "gate-evaluations" && (
          <SurfaceCard className="p-6">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Gate
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Result
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Context
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Created
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
                  {gateEvaluations.map((gateEvaluation) => (
                    <tr key={gateEvaluation.id}>
                      <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white">
                        {gateEvaluation.gateId}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(gateEvaluation.overallResult)}`}>
                          {gateEvaluation.overallResult}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        <pre className="text-xs overflow-auto max-w-xs">
                          {JSON.stringify(gateEvaluation.evaluationContext, null, 2)}
                        </pre>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {new Date(gateEvaluation.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        )}
      </div>

      {/* Create Rule Modal */}
      {showCreateRule && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <SurfaceCard className="w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Create Policy Rule</h2>
              <button
                onClick={() => setShowCreateRule(false)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateRule} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Name
                </label>
                <input
                  id="name"
                  name="name"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="description" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Description
                </label>
                <textarea
                  id="description"
                  name="description"
                  required
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="conditions" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Conditions (JSON)
                </label>
                <textarea
                  id="conditions"
                  name="conditions"
                  placeholder='{"resourceType": "user", "action": "create"}'
                  required
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="actions" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Actions (comma-separated)
                </label>
                <input
                  id="actions"
                  name="actions"
                  placeholder="allow,deny,audit"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="priority" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Priority
                </label>
                <input
                  id="priority"
                  name="priority"
                  type="number"
                  min="0"
                  max="1000"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowCreateRule(false)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Create
                </button>
              </div>
            </form>
          </SurfaceCard>
        </div>
      )}

      {/* Create Gate Modal */}
      {showCreateGate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <SurfaceCard className="w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Create Policy Gate</h2>
              <button
                onClick={() => setShowCreateGate(false)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateGate} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Name
                </label>
                <input
                  id="name"
                  name="name"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="description" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Description
                </label>
                <textarea
                  id="description"
                  name="description"
                  required
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="gateType" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Gate Type
                </label>
                <select
                  id="gateType"
                  name="gateType"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                >
                  <option value="">Select gate type</option>
                  <option value="pre-deployment">Pre-Deployment</option>
                  <option value="post-deployment">Post-Deployment</option>
                  <option value="runtime">Runtime</option>
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="rules" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Rules (comma-separated rule IDs)
                </label>
                <input
                  id="rules"
                  name="rules"
                  placeholder="rule1,rule2,rule3"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowCreateGate(false)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Create
                </button>
              </div>
            </form>
          </SurfaceCard>
        </div>
      )}

      {/* Evaluate Policy Modal */}
      {showEvaluatePolicy && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <SurfaceCard className="w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Evaluate Policy</h2>
              <button
                onClick={() => setShowEvaluatePolicy(false)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleEvaluatePolicy} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="resourceType" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Resource Type
                </label>
                <input
                  id="resourceType"
                  name="resourceType"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="resourceId" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Resource ID
                </label>
                <input
                  id="resourceId"
                  name="resourceId"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="action" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Action
                </label>
                <input
                  id="action"
                  name="action"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="subjectId" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Subject ID
                </label>
                <input
                  id="subjectId"
                  name="subjectId"
                  required
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white"
                />
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowEvaluatePolicy(false)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Evaluate
                </button>
              </div>
            </form>
          </SurfaceCard>
        </div>
      )}

      {/* View Rule Modal */}
      {selectedRule && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <SurfaceCard className="w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">{selectedRule.name}</h2>
              <button
                onClick={() => setSelectedRule(null)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">{selectedRule.description}</p>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Status</label>
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full mt-1 ${getStatusColor(selectedRule.status)}`}>
                    {selectedRule.status}
                  </span>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Priority</label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{selectedRule.priority}</p>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Conditions</label>
                <pre className="mt-1 p-2 bg-gray-100 dark:bg-gray-800 rounded text-sm overflow-auto max-h-32">
                  {JSON.stringify(selectedRule.conditions, null, 2)}
                </pre>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Actions</label>
                <div className="flex flex-wrap gap-2">
                  {selectedRule.actions.map((action) => (
                    <span key={action} className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(action)}`}>
                      {action}
                    </span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Created</label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{new Date(selectedRule.createdAt).toLocaleString()}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Updated</label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{new Date(selectedRule.updatedAt).toLocaleString()}</p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => setSelectedRule(null)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Close
                </button>
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* View Gate Modal */}
      {selectedGate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <SurfaceCard className="w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">{selectedGate.name}</h2>
              <button
                onClick={() => setSelectedGate(null)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">{selectedGate.description}</p>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Type</label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{selectedGate.gateType}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Status</label>
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full mt-1 ${getStatusColor(selectedGate.status)}`}>
                    {selectedGate.status}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Rules</label>
                <div className="flex flex-wrap gap-2">
                  {selectedGate.rules.map((ruleId) => (
                    <span key={ruleId} className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200">
                      {ruleId}
                    </span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Created</label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{new Date(selectedGate.createdAt).toLocaleString()}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Updated</label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{new Date(selectedGate.updatedAt).toLocaleString()}</p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => setSelectedGate(null)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Close
                </button>
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* Evaluation Result Modal */}
      {evaluationResult && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
          <SurfaceCard className="w-full max-w-lg p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Policy Evaluation Result</h2>
              <button
                onClick={() => setEvaluationResult(null)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Overall Result</label>
                <span className={`inline-flex px-4 py-2 text-lg font-semibold rounded-full ${getStatusColor(evaluationResult.overallResult)}`}>
                  {evaluationResult.overallResult.toUpperCase()}
                </span>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Evaluations ({evaluationResult.evaluations.length})</label>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {evaluationResult.evaluations.map((evaluation) => (
                    <div key={evaluation.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-medium">{evaluation.ruleId}</span>
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(evaluation.evaluationResult)}`}>
                          {evaluation.evaluationResult}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        {evaluation.resourceType}:{evaluation.resourceId} - {evaluation.action}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              {evaluationResult.violations.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Violations ({evaluationResult.violations.length})</label>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {evaluationResult.violations.map((violation) => (
                      <div key={violation.id} className="p-2 bg-red-50 dark:bg-red-900/20 rounded border border-red-200 dark:border-red-800">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-medium">{violation.violationType}</span>
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getSeverityColor(violation.severity)}`}>
                            {violation.severity}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                          Evaluation: {violation.evaluationId}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-end">
                <button
                  onClick={() => setEvaluationResult(null)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500"
                >
                  Close
                </button>
              </div>
            </div>
          </SurfaceCard>
        </div>
      )}
    </div>
  );
};