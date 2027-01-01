import { useSceneTarget } from "../layout/SceneContext.js";
import { useT } from "../../i18n/locale.js";
import { LayerIcon, useLayerSelection } from "../common/LayerControls.js";
import { useState, useEffect, useRef, useMemo, useLayoutEffect } from "react";
import { layerInstances, readDraftSource, matchesDraftSource, videoTrackOffset, type DraftTrack, type Template } from "@openmotion/shared";
import { openSceneTool } from "../chat/videoSession.js";
import { openDraft } from "../chat/DraftStudio.js";
import { useChatStore } from "../../store/chatStore.js";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import * as api from "../../api/endpoints.js";
import { AnimatePresence } from "../AnimatePresence.js";
import { useFlipRegistry } from "../../hooks/useMotionValue.js";
import { EmptyState } from "../common/EmptyState.js";

export function LayersPanel() {
  const tr = useT();
  const components = useProjectStore((s) => s.components);
  const projectId = useProjectStore((s) => s.projectId);
  const addComponentLocal = useProjectStore((s) => s.addComponentLocal);
  const removeComponentLocal = useProjectStore((s) => s.removeComponentLocal);
  const applySpecUpdate = useProjectStore((s) => s.applySpecUpdate);
  const patchComponentLocal = useProjectStore((s) => s.patchComponentLocal);
  const selectedId = useUiStore((s) => s.selectedComponentId);
  const selectComponent = useUiStore((s) => s.selectComponent);
  const setHoveredComponentId = useUiStore((s) => s.setHoveredComponentId);
  const triggerReplay = useUiStore((s) => s.triggerReplay);
  const hiddenIds = useUiStore((s) => s.hiddenIds);
  const toggleHidden = useUiStore((s) => s.toggleHidden);
  const lockedIds = useUiStore((s) => s.lockedIds);
  const toggleLock = useUiStore((s) => s.toggleLock);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTemplate, setNewTemplate] = useState("");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    api.listTemplates().then((t) => {
      if (alive) setTemplates(t);
    }).catch(() => { /* keep empty */ });
    return () => { alive = false; };
  }, []);

  const sorted = useMemo(
    () => [...components].sort((a, b) => a.orderIndex - b.orderIndex),
    [components],
  );
  const grouped = templates.reduce<Record<string, Template[]>>((acc, t) => {
    (acc[t.category] ??= []).push(t);
    return acc;
  }, {});

  // Flatten the parent/child tree into a render-ordered list with depth info
  // so we can iterate once and still respect the tree indentation. Virtual
  // group containers (parentId starting with "grp-") are rendered as
  // collapsible group headers so grouped components stay visible.
  const collapsedGroups = useUiStore((s) => s.collapsedGroups);
  const toggleGroupCollapsed = useUiStore((s) => s.toggleGroupCollapsed);
  const groupComponentsLocal = useProjectStore((s) => s.groupComponentsLocal);
  const ungroupComponentsLocal = useProjectStore((s) => s.ungroupComponentsLocal);
  const selectedIds = useUiStore((s) => s.selectedIds);

  const selectLayer = useLayerSelection();
  const [search, setSearch] = useState("");
  const scenes = useProjectStore(s=>s.project?.scenes);
  const target=useSceneTarget();
  const currentId=target?.scenes[target.index].id;
  const tokens=useProjectStore(s=>s.project?.tokens);
  const draft=useMemo(()=>tokens && readDraftSource(tokens),[tokens]);
  const script=target?.script;
  const busy=useProjectStore(s=>s.loading || s.historyBusy);
  const streaming=useChatStore(s=>s.isStreaming);
  const [opened,setOpened]=useState<Set<string>>(new Set());
  const [filter, setFilter] = useState(currentId?"current":"all");
  const query = search.trim().toLowerCase();
  const filtering = !!query || (filter !== "all" && filter !== "current");
  const scoped = useMemo(() => filter === "current" && currentId
    ? sorted.filter(c => !c.sceneId || c.sceneId === currentId) : sorted, [filter, currentId, sorted]);
  const resetFilters = () => { setSearch(""); setFilter("all"); };
  useEffect(()=>{
    setSearch("");setFilter(currentId?"current":"all");
    setOpened(new Set());
  },[projectId,!!currentId]);

  // Fold intact runs in the inspector without changing canvas order or group membership.
  const repeats=useMemo(()=>{
    const runs=new Map<string,{name:string;ids:string[];source:number;scene?:number}>();
    const parents=new Set(scoped.map(c=>c.parentId));
    function collect(tracks:DraftTrack[],layers:typeof scoped,scene?:number){
      let start=scene===undefined?0:videoTrackOffset;
      tracks.forEach((track,source)=>{
        const count=track.repeat?.count??1;
        const group=layers.slice(start,start+count);
        start+=count;
        if(count===1 || group.length!==count)return;
        const instances=layerInstances([track]);
        if(group.some((c,i)=>c.parentId || parents.has(c.id) || c.name!==instances[i].track.name))return;
        const run={name:track.name,source,scene,ids:group.map(c=>c.id)};
        for(const id of run.ids)runs.set(id,run);
      });
    }
    if(draft)collect(draft.tracks,scoped);
    script?.scenes.forEach((scene,i)=>{
      if(scene.kind==="motion")collect(scene.tracks,scoped.filter(c=>c.sceneId===scenes?.[i]?.id),i);
    });
    return runs;
  },[draft,script,scenes,scoped]);

  const flatList = useMemo(() => {
    type FlatItem =
      | { type:"repeat";groupId:string;name:string;ids:string[];source:number;scene?:number }
      | { type: "component"; component: typeof scoped[number]; depth: number }
      | { type: "group"; groupId: string; depth: number; count: number };
    const out: FlatItem[] = [];
    if (filtering) {
      for (const component of scoped) {
        if (!component.name.toLowerCase().includes(query)) continue;
        if (filter.startsWith("scene:") && component.sceneId!==filter.slice(6)) continue;
        if (filter === "hidden" && !hiddenIds.has(component.id)) continue;
        if (filter === "visible" && hiddenIds.has(component.id)) continue;
        if (filter === "locked" && !lockedIds.has(component.id)) continue;
        out.push({ type: "component", component, depth: 0 });
      }
      return out;
    }
    const ids = new Set(scoped.map(c => c.id));
    const childrenOf = (id: string | null) =>
      scoped.filter(c => id === null
        ? !c.parentId || (!c.parentId.startsWith("grp-") && !ids.has(c.parentId))
        : c.parentId === id);
    // Collect virtual group IDs (parentId starts with "grp-" but no matching component exists)
    const groupIds = new Set<string>();
    for (const c of scoped) {
      if (c.parentId && c.parentId.startsWith("grp-")) groupIds.add(c.parentId);
    }
    const visit = (parent: string | null, depth: number) => {
      // Render virtual group headers before regular children
      if (parent === null) {
        for (const gid of groupIds) {
          const groupChildren = scoped.filter((c) => c.parentId === gid);
          out.push({ type: "group", groupId: gid, depth: 0, count: groupChildren.length });
          if (!collapsedGroups.has(gid)) {
            for (const c of groupChildren) {
              out.push({ type: "component", component: c, depth: 1 });
            }
          }
        }
      }
      for (const c of childrenOf(parent)) {
        const run=repeats.get(c.id);
        if(run){
          const groupId=run.ids[0];
          if(c.id===groupId)out.push({type:"repeat",groupId,...run});
          if(opened.has(groupId))out.push({type:"component",component:c,depth:1});
          continue;
        }
        out.push({ type: "component", component: c, depth });
        visit(c.id, depth + 1);
      }
    };
    visit(null, 0);
    return out;
  }, [scoped, collapsedGroups, filtering, query, filter, hiddenIds, lockedIds, repeats, opened]);

  // Per-instance FlipRegistry drives FLIP animations when reorder operations
  // change the layer order. We snapshot before React commits the new layout
  // and play the inverse transform after the browser paints.
  const flipRegistry = useFlipRegistry();
  const flipTrigger = flatList.map((item) => item.type === "component" ? item.component.id : `grp-${item.groupId}`).join("|");
  const layerList = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = layerList.current;
    if (!list || !selectedId || adding) return;
    // Scroll only the layer list, leaving the canvas and other panels in place.
    const reveal = () => {
      const row = list.querySelector<HTMLElement>(`[data-layer-row="${CSS.escape(selectedId)}"]`)
        ?? list.querySelector<HTMLElement>('.repeat-row[data-selected="true"]');
      if (!row || !list.clientHeight) return;
      const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
      if (top < 0) list.scrollTop += top;
      else if (top + row.offsetHeight > list.clientHeight) {
        const above = row.previousElementSibling?.getBoundingClientRect();
        const context = above && above.height + row.offsetHeight <= list.clientHeight ? above.height : 0;
        list.scrollTop += top - context;
      }
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    return () => observer.disconnect();
  }, [selectedId, flipTrigger, adding]);

  const flipOptsRef = useRef({ duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)", enterNew: true });
  useLayoutEffect(() => {
    flipRegistry.snapshot();
  }, [flipTrigger, flipRegistry]);
  useLayoutEffect(() => {
    const raf = requestAnimationFrame(() => {
      flipRegistry.play(flipOptsRef.current);
    });
    return () => cancelAnimationFrame(raf);
  }, [flipTrigger, flipRegistry]);

  useEffect(() => {
    if (renamingId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingId]);

  const handleAdd = async () => {
    if (!projectId || !newName.trim()) return;
    try {
      const comp = await api.createComponent(projectId, {
        name: newName.trim(),
        templateId: newTemplate || undefined,
      });
      addComponentLocal(comp);
      setNewName("");
      if(currentId)resetFilters();
      setNewTemplate("");
      setAdding(false);
      triggerReplay();
    } catch {
      /* ignore */
    }
  };

  const handleDelete = async (componentId: string) => {
    if (!projectId) return;
    try {
      await api.removeComponent(projectId, componentId);
      removeComponentLocal(componentId);
      if (selectedId === componentId) selectComponent(null);
    } catch {
      /* ignore */
    } finally {
      setConfirmDeleteId(null);
    }
  };

  const handleDuplicate = async (componentId: string) => {
    if (!projectId) return;
    try {
      const clone = await api.duplicateComponent(projectId, componentId);
      addComponentLocal(clone);
      triggerReplay();
    } catch {
      /* ignore */
    }
  };

  // Reorder only the slots occupied by this scene. Other scenes may be interleaved.
  const moveLayer = async (id: string, destination: "up" | "down" | "first" | "last" | { target: string }) => {
    if (!projectId || filtering) return;
    const ids = scoped.map(c => c.id);
    const from = ids.indexOf(id);
    if (from < 0) return;
    const to = typeof destination === "object" ? ids.indexOf(destination.target)
      : destination === "first" ? 0 : destination === "last" ? ids.length - 1
      : from + (destination === "up" ? -1 : 1);
    if (to < 0 || to >= ids.length || from === to) return;
    ids.splice(from, 1);
    ids.splice(to, 0, id);
    let cursor = 0;
    const scopeIds = new Set(ids);
    const orderedIds = sorted.map(c => scopeIds.has(c.id) ? ids[cursor++] : c.id);
    try {
      const updated = await api.reorderComponents(projectId, orderedIds);
      if (useProjectStore.getState().projectId === projectId) applySpecUpdate(updated);
    } catch (error) {
      if (useProjectStore.getState().projectId === projectId)
        useProjectStore.setState({ historyError: error instanceof Error ? error.message : tr("Move layer") });
    }
  };

  const handleDragStart = (e: React.DragEvent, componentId: string) => {
    setDraggedId(componentId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", componentId);
  };

  const handleDragOver = (e: React.DragEvent, componentId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (draggedId && draggedId !== componentId) {
      setDragOverId(componentId);
    }
  };

  const handleDragLeave = (_componentId: string) => {
    // Only clear if leaving to a different element
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!projectId || !draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    void moveLayer(draggedId, { target: targetId });
    setDraggedId(null);
    setDragOverId(null);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverId(null);
  };

  const startRename = (componentId: string, currentName: string) => {
    setRenamingId(componentId);
    setRenameValue(currentName);
  };

  const commitRename = async () => {
    if (!projectId || !renamingId) return;
    const trimmed = renameValue.trim();
    if (trimmed) {
      try {
        await api.patchComponent(projectId, renamingId, { name: trimmed });
        patchComponentLocal(renamingId, { name: trimmed });
      } catch {
        /* ignore */
      }
    }
    setRenamingId(null);
    setRenameValue("");
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameValue("");
  };

  const handleRenameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void commitRename();
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelRename();
    }
  };

  return (
    <div className="layer-browser h-full flex flex-col" data-adding={adding}>
      <div className="layer-toolbar">
        <label>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="7" cy="7" r="4.5"/><path d="m10 10 4 4"/></svg>
          <input type="search" aria-label={tr("Find layers")} placeholder={tr("Find layers")} value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); resetFilters(); } }} />
        </label>
        <select aria-label={tr("Filter layers")} value={filter} onChange={e=>{
          const next=e.target.value;
          setFilter(next);
          if (!next.startsWith("scene:")) return;
          const layers=components.filter(c=>c.sceneId===next.slice(6));
          if (!layers.length) return;
          const start=Math.min(...layers.map(c=>c.delayMs));
          const end=Math.max(...layers.map(c=>c.delayMs+c.durationMs));
          useUiStore.setState({isPlaying:false,playbackRange:null});
          useUiStore.getState().setPlayheadMs(Math.round(start+(end-start)*.65));
        }}>
          {currentId && <option value="current">{tr("Current scene")}</option>}
          <option value="all">{tr("All")}</option>
          <option value="visible">{tr("Visible")}</option>
          <option value="hidden">{tr("Hidden")}</option>
          <option value="locked">{tr("Locked")}</option>
          {!currentId && !!scenes?.length && <optgroup label={tr("Scenes")}>{scenes.map((s,i)=>
            <option key={s.id} value={"scene:"+s.id}>{i+1} · {s.name}</option>)}</optgroup>}
        </select>
        {projectId && selectedIds.size >= 2 && (
          <button
            onClick={() => {
              const groupId = `grp-${Date.now()}`;
              groupComponentsLocal([...selectedIds], groupId);
            }}
            className="text-[10px] text-gray-500 hover:text-accent px-1.5 h-5 flex items-center justify-center rounded hover:bg-panel2"
            title="Group selected (Ctrl+G)"
            aria-label={tr("Group selected layers")}
          >
            ▢
          </button>
        )}
        {projectId && (
          <button
            onClick={() => setAdding((v) => !v)}
            className="text-xs text-gray-500 hover:text-accent w-5 h-5 flex items-center justify-center rounded hover:bg-panel2"
            title={tr("Add layer")}
            aria-label={tr("Add layer")}
          >
            +
          </button>
        )}
      </div>

      {adding && (
        <div className="px-2 py-2 border-b border-edge space-y-1">
          <input
            type="text"
            placeholder={tr("Layer name")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAdd()}
            className="w-full bg-panel2 border border-edge rounded px-2 py-1 text-xs text-gray-100 focus:outline-none focus:border-accent"
          />
          <select
            value={newTemplate}
            onChange={(e) => setNewTemplate(e.target.value)}
            className="w-full bg-panel2 border border-edge rounded px-2 py-1 text-xs text-gray-100 focus:outline-none focus:border-accent"
          >
            <option value="">{tr("— pick template —")}</option>
            {Object.entries(grouped).map(([cat, list]) => (
              <optgroup key={cat} label={cat}>
                {list.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <button
            onClick={handleAdd}
            disabled={!newName.trim()}
            className="w-full px-2 py-1 rounded bg-accent hover:bg-accent2 disabled:opacity-40 text-black text-[11px] transition-colors"
          >
            {tr("Add")}
          </button>
        </div>
      )}

      <div ref={layerList} className="layer-list flex-1 overflow-y-auto">
        {(filtering || filter === "current") && flatList.length === 0 && sorted.length > 0 && (
          <div className="p-4 text-center text-xs text-gray-400">{tr("No matching layers")}
            <button className="block mx-auto mt-2 text-accent" onClick={resetFilters}>{tr("Clear filters")}</button>
          </div>
        )}
        {sorted.length === 0 && (
          projectId ? (
            <EmptyState
              icon="≡"
              title={tr("No layers yet")}
              hint={tr("Add a layer with the + above, or ask the agent to create one.")}
            />
          ) : (
            <EmptyState icon="◇" title={tr("No project loaded")} hint={tr("Open a project to see its layers.")} />
          )
        )}
        <AnimatePresence duration={200} enterFromScale={0.96} exitToScale={0.96}>
          {flatList.map((item) => {
            if(item.type==="repeat"){
              const expanded=opened.has(item.groupId);
              return <div key={"repeat-"+item.groupId} className="repeat-row" data-selected={item.ids.some(id=>selectedIds.has(id))}>
                <button type="button" data-repeat-group={item.name} aria-expanded={expanded}
                  onClick={()=>setOpened(current=>{
                    const next=new Set(current);
                    if(expanded)next.delete(item.groupId);else next.add(item.groupId);
                    return next;
                  })}>
                  <span aria-hidden="true">{expanded?"▾":"▸"}</span>
                  <strong>{item.name}</strong><small>×{item.ids.length}</small>
                </button>
                <button type="button" data-edit-repeat={item.name} disabled={busy||streaming}
                  title={tr("Edit source layers")} aria-label={tr("Edit source layers")+" · "+item.name}
                  onClick={()=>{
                    if(item.scene!==undefined)return openSceneTool("design",item.scene,item.source);
                    const {project,components}=useProjectStore.getState();
                    if(!draft || !project)return;
                    const revise=!components.some(c=>lockedIds.has(c.id)) && matchesDraftSource({project,components},draft);
                    useUiStore.getState().setIsPlaying(false);
                    openDraft({sample:draft,initialTrack:item.source,revise});
                  }}>{tr("Repeater")} ↗</button>
              </div>;
            }
            if (item.type === "group") {
              const isCollapsed = collapsedGroups.has(item.groupId);
              return (
                <div
                  key={`grp-${item.groupId}`}
                  className="flex items-center gap-1.5 px-2 py-1.5 border-b border-edge/50 bg-panel2/50 cursor-pointer hover:bg-panel2 transition-colors"
                  onClick={() => toggleGroupCollapsed(item.groupId)}
                >
                  <span className="text-[10px] text-gray-500 w-4 flex-shrink-0">{isCollapsed ? "▶" : "▼"}</span>
                  <span className="text-[10px] text-gray-400 flex-shrink-0">▢</span>
                  <span className="flex-1 text-xs text-gray-300 font-medium">Group ({item.count} layers)</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      ungroupComponentsLocal(item.groupId);
                    }}
                    className="text-[10px] text-gray-600 hover:text-red-400 w-4 flex-shrink-0"
                    title={tr("Ungroup")}
                    aria-label={tr("Ungroup layers")}
                  >
                    ✕
                  </button>
                </div>
              );
            }
            const c = item.component;
            const depth = item.depth;
            const isSelected = selectedIds.has(c.id);
            const isHidden = hiddenIds.has(c.id);
            const isLocked = lockedIds.has(c.id);
            const isConfirming = confirmDeleteId === c.id;
            const isRenaming = renamingId === c.id;
            const isDragged = draggedId === c.id;
            const isDragOver = dragOverId === c.id;
            return (
              <div
                key={c.id}
                ref={((el: HTMLElement | null) => flipRegistry.register(c.id, el)) as never}
                draggable={!isRenaming && !filtering}
                data-layer-row={c.id}
                data-selected={isSelected}
                data-hidden={isHidden}
                onDragStart={(e) => handleDragStart(e, c.id)}
                onDragOver={(e) => handleDragOver(e, c.id)}
                onDragLeave={() => handleDragLeave(c.id)}
                onDrop={(e) => handleDrop(e, c.id)}
                onDragEnd={handleDragEnd}
                onClick={e => {
                  if (!isRenaming) selectLayer(e, c.id, flatList.flatMap(row => row.type === "component" ? [row.component.id] : []));
                }}
                onMouseEnter={() => setHoveredComponentId(c.id)}
                onMouseLeave={() => setHoveredComponentId(null)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  startRename(c.id, c.name);
                }}
                className={`group flex items-center gap-1.5 px-2 py-1.5 border-b border-edge/50 cursor-pointer transition-colors ${
                  isSelected ? "bg-accent/20" : "hover:bg-panel2"
                } ${isDragged ? "opacity-40" : ""} ${isDragOver ? "border-t-2 border-t-accent" : ""}`}
                style={depth > 0 ? { paddingLeft: `${8 + depth * 16}px` } : undefined}
              >
                {depth > 0 && <span className="text-gray-700 text-[10px] flex-shrink-0">↳</span>}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleLock(c.id);
                  }}
                  className={`text-[10px] w-4 flex-shrink-0 ${isLocked ? "text-accent" : "text-gray-600 hover:text-gray-300"}`}
                  title={isLocked ? tr("Unlock") : tr("Lock")}
                  aria-label={isLocked ? `Unlock layer ${c.name}` : `Lock layer ${c.name}`}
                  aria-pressed={isLocked}
                >
                  <LayerIcon kind="lock" active={isLocked} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleHidden(c.id);
                  }}
                  className="text-[10px] text-gray-500 hover:text-gray-300 w-4 flex-shrink-0"
                  title={isHidden ? tr("Show") : tr("Hide")}
                  aria-label={isHidden ? `Show layer ${c.name}` : `Hide layer ${c.name}`}
                >
                  <LayerIcon kind="hide" active={isHidden} />
                </button>
                <span aria-hidden="true" className="layer-swatch" style={{
                  backgroundColor: String(c.style.backgroundColor ?? c.style.background ?? c.style.color ?? ""),
                  borderRadius: c.style.borderRadius === "50%" ? "50%" : 3,
                }} />
                <div className="flex-1 min-w-0">
                  {isRenaming ? (
                    <input
                      ref={renameInputRef}
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={handleRenameKeyDown}
                      onBlur={() => void commitRename()}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full bg-panel2 border border-accent rounded px-1 py-0.5 text-xs text-gray-100 focus:outline-none"
                      aria-label={tr("Rename layer")}
                    />
                  ) : (
                    <>
                      <div className={`text-xs truncate ${isSelected ? "text-accent" : "text-gray-300"}`}>
                        {c.name}
                      </div>
                      <div className="layer-timing text-[9px] text-gray-600 font-mono">
                        {c.durationMs}ms · {c.easing?.type === "preset" ? c.easing.name : c.easing?.type}
                      </div>
                    </>
                  )}
                </div>
                {isConfirming ? (
                  <div className="flex items-center gap-0.5 flex-shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(c.id);
                      }}
                      className="text-[9px] px-1 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white"
                      aria-label={`Confirm delete ${c.name}`}
                    >
                      ✓
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(null);
                      }}
                      className="text-[9px] px-1 py-0.5 rounded bg-panel2 border border-edge text-gray-400 hover:text-gray-200"
                      aria-label={`Cancel delete ${c.name}`}
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <div className="layer-actions">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void moveLayer(c.id, "up");
                      }}
                      className="text-[9px] text-gray-600 hover:text-accent w-3.5"
                      disabled={filtering} title={tr("Move up")}
                      aria-label={`Move layer ${c.name} up`}
                    >
                      ↑
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void moveLayer(c.id, "down");
                      }}
                      className="text-[9px] text-gray-600 hover:text-accent w-3.5"
                      disabled={filtering} title={tr("Move down")}
                      aria-label={`Move layer ${c.name} down`}
                    >
                      ↓
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDuplicate(c.id);
                      }}
                      className="text-[9px] text-gray-600 hover:text-accent w-3.5"
                      title={tr("Duplicate layer")}
                      aria-label={`Duplicate layer ${c.name}`}
                    >
                      ⧉
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void moveLayer(c.id, "last");
                      }}
                      className="text-[9px] text-gray-600 hover:text-accent w-3.5"
                      disabled={filtering} title={tr("Bring to front")}
                      aria-label={`Bring layer ${c.name} to front`}
                    >
                      ⤒
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void moveLayer(c.id, "first");
                      }}
                      className="text-[9px] text-gray-600 hover:text-accent w-3.5"
                      disabled={filtering} title={tr("Send to back")}
                      aria-label={`Send layer ${c.name} to back`}
                    >
                      ⤓
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(c.id);
                      }}
                      className="text-[10px] text-gray-600 hover:text-red-400 w-3.5"
                      title={tr("Delete layer")}
                      aria-label={`Delete layer ${c.name}`}
                    >
                      ×
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </AnimatePresence>
      </div>
      {sorted.length > 0 && (
        <div className="layer-summary px-3 py-2 border-t border-edge text-[11px] text-gray-400">
          {filtering || filter === "current" ? <button className="text-accent" onClick={resetFilters}>{filtering ? flatList.length : scoped.length} / {sorted.length} · {tr("Show all layers")}</button>
            : selectedIds.size ? `${selectedIds.size} selected · Shift to select a range` : tr("Drag to reorder · Double-click to rename")}
        </div>
      )}
    </div>
  );
}
