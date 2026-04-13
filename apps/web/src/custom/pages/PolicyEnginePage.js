import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SurfaceCard } from "../../components/Infographic";
export const PolicyEnginePage = () => {
    const [rules, setRules] = useState([]);
    const [evaluations, setEvaluations] = useState([]);
    const [violations, setViolations] = useState([]);
    const [gates, setGates] = useState([]);
    const [gateEvaluations, setGateEvaluations] = useState([]);
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState("rules");
    const [showCreateRule, setShowCreateRule] = useState(false);
    const [showCreateGate, setShowCreateGate] = useState(false);
    const [showEvaluatePolicy, setShowEvaluatePolicy] = useState(false);
    const [selectedRule, setSelectedRule] = useState(null);
    const [selectedGate, setSelectedGate] = useState(null);
    const [evaluationResult, setEvaluationResult] = useState(null);
    const fetchRules = async () => {
        setLoading(true);
        try {
            const response = await apiFetch(`${API_URL}/plugin/policy-engine/rules`);
            if (!response.ok) {
                throw new Error(`Failed to fetch rules (${response.status})`);
            }
            const data = await response.json();
            setRules(data.data || []);
        }
        catch (error) {
            console.error("Failed to fetch rules", error);
            alert("Failed to load policy rules");
        }
        finally {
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
        }
        catch (error) {
            console.error("Failed to fetch evaluations", error);
            alert("Failed to load policy evaluations");
        }
        finally {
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
        }
        catch (error) {
            console.error("Failed to fetch violations", error);
            alert("Failed to load policy violations");
        }
        finally {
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
        }
        catch (error) {
            console.error("Failed to fetch gates", error);
            alert("Failed to load policy gates");
        }
        finally {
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
        }
        catch (error) {
            console.error("Failed to fetch gate evaluations", error);
            alert("Failed to load gate evaluations");
        }
        finally {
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
    const handleCreateRule = async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const ruleData = {
            name: formData.get("name"),
            description: formData.get("description"),
            conditions: formData.get("conditions"),
            actions: formData.get("actions"),
            priority: parseInt(formData.get("priority")),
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
        }
        catch (error) {
            console.error("Failed to create rule", error);
            alert("Failed to create policy rule");
        }
    };
    const handleCreateGate = async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const gateData = {
            name: formData.get("name"),
            description: formData.get("description"),
            gateType: formData.get("gateType"),
            rules: formData.get("rules"),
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
        }
        catch (error) {
            console.error("Failed to create gate", error);
            alert("Failed to create policy gate");
        }
    };
    const handleEvaluatePolicy = async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const evaluationData = {
            resourceType: formData.get("resourceType"),
            resourceId: formData.get("resourceId"),
            action: formData.get("action"),
            subjectId: formData.get("subjectId"),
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
        }
        catch (error) {
            console.error("Failed to evaluate policy", error);
            alert("Failed to evaluate policy");
        }
    };
    const getStatusColor = (status) => {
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
    const getSeverityColor = (severity) => {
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
    return (_jsxs("div", { className: "space-y-6", children: [_jsxs("div", { className: "flex justify-between items-center", children: [_jsxs("div", { children: [_jsx("h1", { className: "text-3xl font-bold", children: "Policy Engine" }), _jsx("p", { className: "text-muted-foreground", children: "Manage policy rules, gates, and evaluations" })] }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => setShowCreateRule(true), className: "inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Create Rule" }), _jsx("button", { onClick: () => setShowCreateGate(true), className: "inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Create Gate" }), _jsx("button", { onClick: () => setShowEvaluatePolicy(true), className: "inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Evaluate Policy" })] })] }), _jsxs("div", { className: "space-y-6", children: [activeTab === "rules" && (_jsx(SurfaceCard, { className: "p-6", children: _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full divide-y divide-gray-200 dark:divide-gray-700", children: [_jsx("thead", { className: "bg-gray-50 dark:bg-gray-800", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Name" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Description" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Status" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Priority" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Actions" })] }) }), _jsx("tbody", { className: "bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700", children: rules.map((rule) => (_jsxs("tr", { children: [_jsx("td", { className: "px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white", children: rule.name }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: rule.description }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(rule.status)}`, children: rule.status }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: rule.priority }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2", children: _jsx("button", { onClick: () => setSelectedRule(rule), className: "text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300", children: "View" }) })] }, rule.id))) })] }) }) })), activeTab === "evaluations" && (_jsx(SurfaceCard, { className: "p-6", children: _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full divide-y divide-gray-200 dark:divide-gray-700", children: [_jsx("thead", { className: "bg-gray-50 dark:bg-gray-800", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Resource" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Action" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Subject" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Result" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Created" })] }) }), _jsx("tbody", { className: "bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700", children: evaluations.map((evaluation) => (_jsxs("tr", { children: [_jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsxs("div", { children: [_jsx("div", { className: "font-medium text-gray-900 dark:text-white", children: evaluation.resourceType }), _jsx("div", { className: "text-sm text-gray-500 dark:text-gray-400", children: evaluation.resourceId })] }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: evaluation.action }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: evaluation.subjectId }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(evaluation.evaluationResult)}`, children: evaluation.evaluationResult }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: new Date(evaluation.createdAt).toLocaleString() })] }, evaluation.id))) })] }) }) })), activeTab === "violations" && (_jsx(SurfaceCard, { className: "p-6", children: _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full divide-y divide-gray-200 dark:divide-gray-700", children: [_jsx("thead", { className: "bg-gray-50 dark:bg-gray-800", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Violation Type" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Severity" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Evaluation" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Created" })] }) }), _jsx("tbody", { className: "bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700", children: violations.map((violation) => (_jsxs("tr", { children: [_jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: violation.violationType }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getSeverityColor(violation.severity)}`, children: violation.severity }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: violation.evaluationId }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: new Date(violation.createdAt).toLocaleString() })] }, violation.id))) })] }) }) })), activeTab === "gates" && (_jsx(SurfaceCard, { className: "p-6", children: _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full divide-y divide-gray-200 dark:divide-gray-700", children: [_jsx("thead", { className: "bg-gray-50 dark:bg-gray-800", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Name" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Type" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Status" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Rules" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Actions" })] }) }), _jsx("tbody", { className: "bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700", children: gates.map((gate) => (_jsxs("tr", { children: [_jsx("td", { className: "px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white", children: gate.name }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: gate.gateType }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(gate.status)}`, children: gate.status }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: _jsx("div", { className: "flex flex-wrap gap-1", children: gate.rules.map((ruleId) => (_jsx("span", { className: "inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200", children: ruleId }, ruleId))) }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2", children: _jsx("button", { onClick: () => setSelectedGate(gate), className: "text-brand-600 hover:text-brand-900 dark:text-brand-400 dark:hover:text-brand-300", children: "View" }) })] }, gate.id))) })] }) }) })), activeTab === "gate-evaluations" && (_jsx(SurfaceCard, { className: "p-6", children: _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "min-w-full divide-y divide-gray-200 dark:divide-gray-700", children: [_jsx("thead", { className: "bg-gray-50 dark:bg-gray-800", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Gate" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Result" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Context" }), _jsx("th", { className: "px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider", children: "Created" })] }) }), _jsx("tbody", { className: "bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700", children: gateEvaluations.map((gateEvaluation) => (_jsxs("tr", { children: [_jsx("td", { className: "px-6 py-4 whitespace-nowrap font-medium text-gray-900 dark:text-white", children: gateEvaluation.gateId }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap", children: _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(gateEvaluation.overallResult)}`, children: gateEvaluation.overallResult }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: _jsx("pre", { className: "text-xs overflow-auto max-w-xs", children: JSON.stringify(gateEvaluation.evaluationContext, null, 2) }) }), _jsx("td", { className: "px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400", children: new Date(gateEvaluation.createdAt).toLocaleString() })] }, gateEvaluation.id))) })] }) }) }))] }), showCreateRule && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4", children: _jsxs(SurfaceCard, { className: "w-full max-w-md p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsx("h2", { className: "text-lg font-semibold", children: "Create Policy Rule" }), _jsx("button", { onClick: () => setShowCreateRule(false), className: "text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white", children: "\u2715" })] }), _jsxs("form", { onSubmit: handleCreateRule, className: "space-y-4", children: [_jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "name", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Name" }), _jsx("input", { id: "name", name: "name", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "description", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Description" }), _jsx("textarea", { id: "description", name: "description", required: true, rows: 3, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "conditions", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Conditions (JSON)" }), _jsx("textarea", { id: "conditions", name: "conditions", placeholder: '{"resourceType": "user", "action": "create"}', required: true, rows: 3, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "actions", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Actions (comma-separated)" }), _jsx("input", { id: "actions", name: "actions", placeholder: "allow,deny,audit", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "priority", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Priority" }), _jsx("input", { id: "priority", name: "priority", type: "number", min: "0", max: "1000", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "flex gap-2 justify-end", children: [_jsx("button", { type: "button", onClick: () => setShowCreateRule(false), className: "px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Cancel" }), _jsx("button", { type: "submit", className: "px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Create" })] })] })] }) })), showCreateGate && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4", children: _jsxs(SurfaceCard, { className: "w-full max-w-md p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsx("h2", { className: "text-lg font-semibold", children: "Create Policy Gate" }), _jsx("button", { onClick: () => setShowCreateGate(false), className: "text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white", children: "\u2715" })] }), _jsxs("form", { onSubmit: handleCreateGate, className: "space-y-4", children: [_jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "name", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Name" }), _jsx("input", { id: "name", name: "name", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "description", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Description" }), _jsx("textarea", { id: "description", name: "description", required: true, rows: 3, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "gateType", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Gate Type" }), _jsxs("select", { id: "gateType", name: "gateType", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white", children: [_jsx("option", { value: "", children: "Select gate type" }), _jsx("option", { value: "pre-deployment", children: "Pre-Deployment" }), _jsx("option", { value: "post-deployment", children: "Post-Deployment" }), _jsx("option", { value: "runtime", children: "Runtime" })] })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "rules", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Rules (comma-separated rule IDs)" }), _jsx("input", { id: "rules", name: "rules", placeholder: "rule1,rule2,rule3", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "flex gap-2 justify-end", children: [_jsx("button", { type: "button", onClick: () => setShowCreateGate(false), className: "px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Cancel" }), _jsx("button", { type: "submit", className: "px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Create" })] })] })] }) })), showEvaluatePolicy && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4", children: _jsxs(SurfaceCard, { className: "w-full max-w-md p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsx("h2", { className: "text-lg font-semibold", children: "Evaluate Policy" }), _jsx("button", { onClick: () => setShowEvaluatePolicy(false), className: "text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white", children: "\u2715" })] }), _jsxs("form", { onSubmit: handleEvaluatePolicy, className: "space-y-4", children: [_jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "resourceType", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Resource Type" }), _jsx("input", { id: "resourceType", name: "resourceType", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "resourceId", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Resource ID" }), _jsx("input", { id: "resourceId", name: "resourceId", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "action", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Action" }), _jsx("input", { id: "action", name: "action", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "space-y-2", children: [_jsx("label", { htmlFor: "subjectId", className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Subject ID" }), _jsx("input", { id: "subjectId", name: "subjectId", required: true, className: "w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-brand-500 focus:border-brand-500 dark:bg-gray-800 dark:text-white" })] }), _jsxs("div", { className: "flex gap-2 justify-end", children: [_jsx("button", { type: "button", onClick: () => setShowEvaluatePolicy(false), className: "px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Cancel" }), _jsx("button", { type: "submit", className: "px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-brand-600 hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Evaluate" })] })] })] }) })), selectedRule && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4", children: _jsxs(SurfaceCard, { className: "w-full max-w-md p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsx("h2", { className: "text-lg font-semibold", children: selectedRule.name }), _jsx("button", { onClick: () => setSelectedRule(null), className: "text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white", children: "\u2715" })] }), _jsx("p", { className: "text-sm text-gray-600 dark:text-gray-400 mb-4", children: selectedRule.description }), _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Status" }), _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full mt-1 ${getStatusColor(selectedRule.status)}`, children: selectedRule.status })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Priority" }), _jsx("p", { className: "text-sm text-gray-500 dark:text-gray-400 mt-1", children: selectedRule.priority })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2", children: "Conditions" }), _jsx("pre", { className: "mt-1 p-2 bg-gray-100 dark:bg-gray-800 rounded text-sm overflow-auto max-h-32", children: JSON.stringify(selectedRule.conditions, null, 2) })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2", children: "Actions" }), _jsx("div", { className: "flex flex-wrap gap-2", children: selectedRule.actions.map((action) => (_jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(action)}`, children: action }, action))) })] }), _jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Created" }), _jsx("p", { className: "text-sm text-gray-500 dark:text-gray-400 mt-1", children: new Date(selectedRule.createdAt).toLocaleString() })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Updated" }), _jsx("p", { className: "text-sm text-gray-500 dark:text-gray-400 mt-1", children: new Date(selectedRule.updatedAt).toLocaleString() })] })] }), _jsx("div", { className: "flex justify-end", children: _jsx("button", { onClick: () => setSelectedRule(null), className: "px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Close" }) })] })] }) })), selectedGate && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4", children: _jsxs(SurfaceCard, { className: "w-full max-w-md p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsx("h2", { className: "text-lg font-semibold", children: selectedGate.name }), _jsx("button", { onClick: () => setSelectedGate(null), className: "text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white", children: "\u2715" })] }), _jsx("p", { className: "text-sm text-gray-600 dark:text-gray-400 mb-4", children: selectedGate.description }), _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Type" }), _jsx("p", { className: "text-sm text-gray-500 dark:text-gray-400 mt-1", children: selectedGate.gateType })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Status" }), _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full mt-1 ${getStatusColor(selectedGate.status)}`, children: selectedGate.status })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2", children: "Rules" }), _jsx("div", { className: "flex flex-wrap gap-2", children: selectedGate.rules.map((ruleId) => (_jsx("span", { className: "inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200", children: ruleId }, ruleId))) })] }), _jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Created" }), _jsx("p", { className: "text-sm text-gray-500 dark:text-gray-400 mt-1", children: new Date(selectedGate.createdAt).toLocaleString() })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300", children: "Updated" }), _jsx("p", { className: "text-sm text-gray-500 dark:text-gray-400 mt-1", children: new Date(selectedGate.updatedAt).toLocaleString() })] })] }), _jsx("div", { className: "flex justify-end", children: _jsx("button", { onClick: () => setSelectedGate(null), className: "px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Close" }) })] })] }) })), evaluationResult && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4", children: _jsxs(SurfaceCard, { className: "w-full max-w-lg p-6", children: [_jsxs("div", { className: "flex justify-between items-center mb-4", children: [_jsx("h2", { className: "text-lg font-semibold", children: "Policy Evaluation Result" }), _jsx("button", { onClick: () => setEvaluationResult(null), className: "text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-white", children: "\u2715" })] }), _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2", children: "Overall Result" }), _jsx("span", { className: `inline-flex px-4 py-2 text-lg font-semibold rounded-full ${getStatusColor(evaluationResult.overallResult)}`, children: evaluationResult.overallResult.toUpperCase() })] }), _jsxs("div", { children: [_jsxs("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2", children: ["Evaluations (", evaluationResult.evaluations.length, ")"] }), _jsx("div", { className: "space-y-2 max-h-40 overflow-y-auto", children: evaluationResult.evaluations.map((evaluation) => (_jsxs("div", { className: "p-2 bg-gray-50 dark:bg-gray-800 rounded", children: [_jsxs("div", { className: "flex justify-between items-center", children: [_jsx("span", { className: "text-sm font-medium", children: evaluation.ruleId }), _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(evaluation.evaluationResult)}`, children: evaluation.evaluationResult })] }), _jsxs("p", { className: "text-xs text-gray-500 dark:text-gray-400 mt-1", children: [evaluation.resourceType, ":", evaluation.resourceId, " - ", evaluation.action] })] }, evaluation.id))) })] }), evaluationResult.violations.length > 0 && (_jsxs("div", { children: [_jsxs("label", { className: "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2", children: ["Violations (", evaluationResult.violations.length, ")"] }), _jsx("div", { className: "space-y-2 max-h-40 overflow-y-auto", children: evaluationResult.violations.map((violation) => (_jsxs("div", { className: "p-2 bg-red-50 dark:bg-red-900/20 rounded border border-red-200 dark:border-red-800", children: [_jsxs("div", { className: "flex justify-between items-center", children: [_jsx("span", { className: "text-sm font-medium", children: violation.violationType }), _jsx("span", { className: `inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getSeverityColor(violation.severity)}`, children: violation.severity })] }), _jsxs("p", { className: "text-xs text-gray-500 dark:text-gray-400 mt-1", children: ["Evaluation: ", violation.evaluationId] })] }, violation.id))) })] })), _jsx("div", { className: "flex justify-end", children: _jsx("button", { onClick: () => setEvaluationResult(null), className: "px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500", children: "Close" }) })] })] }) }))] }));
};
