/* Objetos y mochila de la campaña. Los modos originales no usan este estado. */
window.createMetroBackpack = function (st, hpMax, enMax, toast, view) {
  const balance = CONFIG.metro;
  const items = {
    workshopPistol: { name: "Pistola de taller", kind: "weapon", ...balance.pistolaTaller, ammo: "rounds", text: "Fabricada por el Ingeniero · R para recargar" },
    guardPistol: { name: "Revólver del guardia", kind: "weapon", ...balance.pistolaGuardia, ammo: "rounds", text: "Daño alto · cargador pequeño" },
    templeBlade: { name: "Sable ceremonial", kind: "weapon", ...balance.sableCeremonial, text: "Cuerpo a cuerpo · golpe más fuerte y más lento" },
    jumpShot: { name: "Shot de salto", kind: "supply", limit: 3, text: "Altura de salto del Atleta durante 45 segundos" },
    concentrate: { name: "Concentrado energético", kind: "material", limit: 24, text: "Materia prima para los shots del Atleta" },
    powder: { name: "Compuesto de carga", kind: "material", limit: 24, text: "El Cantante lo usa para mejorar munición" },
    amplified: { name: "Munición potenciada", kind: "material", limit: 36, text: "+35% de daño · se carga primero con R en cualquier arma con cargador" },
    saber: { name: "Sable de rescate", kind: "weapon", ...balance.sable, text: "Cuerpo a cuerpo · sin munición" },
    suppressed: { name: "Pistola silenciada", kind: "weapon", ...balance.silenciada, ammo: "rounds", silent: true, text: "Exclusiva de la Secretaria · R para recargar" },
    rounds: { name: "Cartuchos", kind: "material", limit: 48, text: "Munición de pistolas y revólveres" },
    boost: { name: "Gel de impulso", kind: "supply", limit: 3, text: "Exclusivo del Atleta · recupera aguante y un salto en el aire" },
    medical: { name: "Insumos médicos", kind: "material", limit: 12, text: "El Médico fabrica botiquines desde I" },
    pistol: { name: "Pistola de servicio", kind: "weapon", damage: 23, rate: .28, text: "Daño 23 · munición de respaldo ilimitada" },
    carbine: { magazine: balance.cargadores.carbine, ammo: "cells", name: "Carabina de rescate", kind: "weapon", damage: 41, rate: .23, powered: true, text: "Daño 41 · celdas · R para recargar" },
    nailer: { magazine: balance.cargadores.nailer, ammo: "cells", name: "Clavadora de taller", kind: "weapon", damage: 46, rate: .31, powered: true, text: "Daño 46 · celdas · R para recargar" },
    coil: { magazine: balance.cargadores.coil, ammo: "cells", name: "Carabina de bobina", kind: "weapon", damage: 76, rate: .36, powered: true, text: "Daño 76 · celdas · R para recargar" },
    vest: { name: "Chaleco liviano", kind: "armor", rating: 4, text: "Reduce 4 puntos del daño recibido" },
    plates: { name: "Chaleco con placas", kind: "armor", rating: 8, text: "Reduce 8 puntos del daño recibido" },
    medkit: { name: "Botiquín", kind: "supply", limit: 5, text: "Recupera vida · acceso rápido con H" },
    energy: { name: "Bebida energética", kind: "supply", limit: 4, text: "Recupera aguante y energía de habilidades" },
    cells: { name: "Celdas", kind: "material", limit: 72, text: "Munición de las armas especiales" },
    scrap: { name: "Chatarra", kind: "material", limit: 45, text: "Material de fabricación" },
    circuit: { name: "Circuitos", kind: "material", limit: 22, text: "Material de fabricación" },
    kit: { name: "Kit de calibración", kind: "supply", limit: 5, text: "Añade +4 de daño a tu equipo de disparo" }
  };
  const recipes = [
    { id: "workshopPistol", cost: { scrap: 3, circuit: 1 } },
    { id: "rounds", qty: 24, cost: { scrap: 2 } },
    { id: "saber", cost: { scrap: 4 } },
    { id: "suppressed", cost: { scrap: 4, circuit: 2 } },
    { id: "nailer", cost: { scrap: 4, circuit: 1 } },
    { id: "coil", cost: { scrap: 8, circuit: 4 } },
    { id: "cells", qty: 12, cost: { scrap: 2, circuit: 1 } },
    { id: "plates", cost: { scrap: 7, circuit: 2 } }
  ];
  const medicalRecipe = { id: "medkit", cost: { medical: balance.insumosBotiquin } };
  const athleteRecipe = { id: "jumpShot", cost: { concentrate: 2 } };
  const voiceRecipes = ["rounds","cells"].map(ammo => ({ id: "amplified", qty: 6, cost: { [ammo]: 6, powder: 1 } }));
  const stock = new Map(), magazines = new Map(), reserved = new Map();
  const hotbar = Array(4).fill(null);
  const availableRecipes = () => workshop ? recipes : role.medic ? [medicalRecipe]
    : role.athlete ? [athleteRecipe] : role.singer ? voiceRecipes : [];
  let selected, quickSignature="", jumpUntil=0;
  function weaponAllowed(id) { return id !== "suppressed" || role.secretary; }
  let role, equippedWeapon, equippedArmor, calibration = 0, workshop = false;
  const quantity = id => stock.get(id) || 0;
  const limit = id => (items[id].limit || 1) + (role?.capacity && items[id].limit ? role.capacity : 0);
  const room = id => Math.max(0, limit(id) - quantity(id) - (reserved.get(id)||0));

  function add(id, amount = 1) {
    const accepted = Math.min(room(id), amount);
    if (accepted) {
      stock.set(id, quantity(id) + accepted);
      if(items[id].kind!=="material"&&!hotbar.includes(id)){
        const slot=hotbar.indexOf(null);
        if(slot>=0)hotbar[slot]=id;
      }
    }
    return accepted;
  }

  function spend(id, amount) {
    const remaining = quantity(id) - amount;
    if (remaining > 0) stock.set(id, remaining);
    else stock.delete(id);
  }

  function begin(profession) {
    role = profession;

  }

  function use(id) {
    if (!quantity(id)) {
      toast("NO TIENES " + items[id].name.toUpperCase(), "#ffad95");
      return false;
    }
    const item = items[id];
    if (item.kind === "weapon") {
      if (!weaponAllowed(id)) return false;
      equippedWeapon = id;
    } else if (item.kind === "armor") {
      equippedArmor = id;
    } else if (id === "medkit") {
      if (st.hp >= hpMax()) { toast("YA TIENES LA VIDA LLENA"); return false; }
      st.hp = Math.min(hpMax(), st.hp + role.healing);
      spend(id, 1);
    } else if (id === "energy") {
      if (st.sta >= 99 && st.en >= enMax() - 1) { toast("YA TIENES ENERGÍA SUFICIENTE"); return false; }
      st.sta = 100;
      st.en = Math.min(enMax(), st.en + 40);
      st.exh = false;
      spend(id, 1);
    } else if (id === "jumpShot") {
      jumpUntil=performance.now()+balance.shotDuracion*1000;
      st.sta=100;
      st.exh=false;
      spend(id,1);
    } else if (id === "boost") {
      if (!role.athlete) return false;
      if (st.sta >= 99 && st.airJumps > 0) { toast("YA TIENES AGUANTE Y DOBLE SALTO"); return false; }
      st.sta = 100;
      st.exh = false;
      st.airJumps = Math.max(1,st.airJumps);
      spend(id,1);
    } else if (id === "kit") {
      calibration += 4;
      spend(id, 1);
    } else return false;
    toast((item.kind === "weapon" || item.kind === "armor" ? "EQUIPADO · " : "USADO · ") + item.name);
    if (!view.panel.hidden) render();
    return true;
  }

  function craft(recipe) {
    if (!availableRecipes().includes(recipe) || !room(recipe.id)) return;
    const costs = Object.entries(recipe.cost);
    if (recipe.qty && room(recipe.id) < recipe.qty) return;
    if (costs.some(([id, amount]) => quantity(id) < amount)) return;
    for (const [id, amount] of costs) spend(id, amount);
    add(recipe.id, recipe.qty);
    toast("FABRICADO · " + items[recipe.id].name, "#ffc56f");
    render();
  }

  function row(parent, name, detail, label, action, disabled = false) {
    const entry = document.createElement("li");
    const body = document.createElement("span");
    const title = document.createElement("strong");
    const description = document.createElement("small");
    title.textContent = name;
    description.textContent = detail;
    body.append(title, description);
    entry.append(body);
    if (action) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.disabled = disabled;
      button.addEventListener("click", action);
      entry.append(button);
    }
    parent.append(entry);
  }

  const groups=[["weapon","Armas"],["supply","Consumo"],["armor","Protección"],["material","Munición y materiales"]];
  function drawQuick(){
    const seconds=Math.max(0,Math.ceil((jumpUntil-performance.now())/1000));
    const signature=JSON.stringify([hotbar.map(id=>[id,quantity(id)]),equippedWeapon,equippedArmor,seconds]);
    if(signature===quickSignature)return;
    quickSignature=signature;
    view.hud.replaceChildren();
    for(const [index,id] of hotbar.entries()){
      const slot=document.createElement("span");
      slot.classList.toggle("equipped",!!id&&[equippedWeapon,equippedArmor].includes(id));
      const key=document.createElement("kbd");
      key.textContent=index+1;
      slot.append(key,document.createTextNode(id&&quantity(id)?items[id].name:"—"));
      view.hud.append(slot);
    }
    view.effect.textContent=seconds?"Salto alto · "+seconds+" s":"";
  }

  function assign(index,id){
    if(index<0||index>=hotbar.length||!id||!quantity(id)||items[id].kind==="material")return false;
    const previous=hotbar.indexOf(id);
    if(previous>=0)hotbar[previous]=null;
    hotbar[index]=id;
    drawQuick();
    if(!view.panel.hidden)render();
    return true;
  }

  function quick(index){
    if(!view.panel.hidden)return assign(index,selected);
    const id=hotbar[index];
    if(id&&quantity(id))return use(id);
    toast("ESPACIO RÁPIDO "+(index+1)+" VACÍO · ABRE LA MOCHILA");
    return false;
  }

  function render(){
    view.items.replaceChildren();
    view.details.replaceChildren();
    view.recipes.replaceChildren();
    if(!quantity(selected))selected=[...stock.keys()][0];
    for(const [kind,label] of groups){
      const ids=Object.keys(items).filter(id=>items[id].kind===kind&&quantity(id));
      if(!ids.length)continue;
      const heading=document.createElement("h3");heading.textContent=label;
      const grid=document.createElement("div");grid.className="metroItemGrid";
      for(const id of ids){
        const button=document.createElement("button");
        button.type="button";button.dataset.item=id;
        button.className="metroItem";
        button.setAttribute("aria-pressed",String(id===selected));
        const slot=hotbar.indexOf(id);
        button.textContent=items[id].name+(items[id].limit?" ×"+quantity(id):"")+(slot<0?"":" · "+(slot+1));
        button.onclick=()=>{selected=id;render();};
        button.ondblclick=()=>use(id);
        grid.append(button);
      }
      view.items.append(heading,grid);
    }
    if(selected){
      const id=selected,item=items[id], equipped=id===equippedWeapon||id===equippedArmor;
      const gear=item.kind==="weapon"||item.kind==="armor";
      row(view.details,item.name+(item.limit?" · "+quantity(id)+"/"+limit(id):""),item.text,equipped?"Equipado":gear?"Equipar":"Usar",
        item.kind==="material"?null:()=>use(id),equipped||!weaponAllowed(id));
      if(item.kind!=="material"){
        const slots=document.createElement("div");slots.className="metroSlotChoices";
        const label=document.createElement("span");label.textContent="Asignar a";slots.append(label);
        hotbar.forEach((_,index)=>{
          const button=document.createElement("button");button.type="button";button.textContent=index+1;
          button.onclick=()=>assign(index,id);slots.append(button);
        });
        view.details.append(slots);
      }
      if(coop.connected&&coop.canShare(id)){
        const target=document.createElement("select");target.setAttribute("aria-label","Compañero que recibe");
        target.add(new Option("Elige a un compañero",""));
        const eligible=coop.nearby().filter(peer=>id!=="suppressed"||peer.role==="secretary");
        if(eligible.length===1)target.options[0].disabled=true;
        for(const peer of eligible)target.add(new Option(peer.name,peer.id));
        if(eligible.length===1)target.selectedIndex=1;
        const amount=document.createElement("input");amount.type="number";amount.min=1;amount.max=quantity(id);
        amount.value=String(item.kind==="material"?Math.min(quantity(id),12):1);
        amount.setAttribute("aria-label","Cantidad para entregar");
        const button=document.createElement("button");button.type="button";button.textContent="Entregar";
        button.onclick=()=>give(id,target.value,Number(amount.value));
        const entry=document.createElement("li");entry.className="metroGift";
        entry.append(target,amount,button);view.details.append(entry);
      }
    }
    drawQuick();
    const offered = availableRecipes();
    view.workshop.hidden = !offered.length;
    if (offered.length) {
      for (const recipe of offered) {
        const costs = Object.entries(recipe.cost);
        const disabled = room(recipe.id) < (recipe.qty || 1) || costs.some(([id, amount]) => quantity(id) < amount);
        row(view.recipes, items[recipe.id].name + (recipe.qty ? " ×" + recipe.qty : ""),
          costs.map(([id, amount]) => items[id].name + " " + quantity(id) + "/" + amount).join(" · "),
          "Fabricar", () => craft(recipe), disabled);
      }
    }
  }

  function open(atBench) {
    workshop = atBench && !!role.engineer;
    view.title.textContent = workshop ? "Banco de trabajo" : "Mochila";
    view.panel.hidden = false;
    render();
  }

  function close() {
    workshop = false;
    view.panel.hidden = true;
  }

  function shot() {
    if (!equippedWeapon) {
      toast("EQUIPA UN ARMA EN LA MOCHILA · I");
      return null;
    }
    const weapon = items[equippedWeapon];
    let multiplier=1;
    if (weapon.ammo) {
      const mag=magazines.get(equippedWeapon);
      if (!mag || !mag.normal&&!mag.amplified) { toast("CARGADOR VACÍO · R PARA RECARGAR"); return null; }
      if(mag.amplified){mag.amplified--;multiplier=balance.municionPotente;}
      else mag.normal--;
    }
    const damage = (weapon.damage + role.damage + (weapon.reach ? 0 : calibration)) *
      (role.singer ? balance.cantanteMultiplicador : 1)*multiplier;
    return { ...weapon, damage };
  }

  function reload() {
    const weapon = items[equippedWeapon];
    if (!weapon?.ammo) return false;
    const mag = magazines.get(equippedWeapon)||{normal:0,amplified:0};
    const free=weapon.magazine-mag.normal-mag.amplified;
    const premium=Math.min(free,quantity("amplified"));
    const normal=Math.min(free-premium,quantity(weapon.ammo));
    if(!premium&&!normal){toast(free?"SIN MUNICIÓN DE RESERVA":"CARGADOR LLENO");return false;}
    spend("amplified",premium);spend(weapon.ammo,normal);
    mag.amplified+=premium;mag.normal+=normal;
    magazines.set(equippedWeapon,mag);
    st.cd[0]=Math.max(st.cd[0],.75);
    toast(premium?"RECARGADO · INCLUYE MUNICIÓN POTENCIADA":"ARMA RECARGADA");
    return true;
  }

  function give(id,target,amount=1){
    if(!Number.isInteger(amount)||amount<1||amount>quantity(id))return false;
    if(!coop.give(id,target,amount))return false;
    spend(id,amount);
    reserved.set(id,(reserved.get(id)||0)+amount);
    if(!quantity(id)){
      if(equippedWeapon===id)equippedWeapon=null;
      if(equippedArmor===id)equippedArmor=null;
    }
    if(!view.panel.hidden)render();
    return true;
  }

  function finishGift(id,amount,accepted){
    reserved.set(id,Math.max(0,(reserved.get(id)||0)-amount));
    if(!accepted)add(id,amount);
    else if(items[id].kind==="weapon"){
      const mag=magazines.get(id);
      if(mag){add(items[id].ammo,mag.normal);add("amplified",mag.amplified);magazines.delete(id);}
    }
    if(!view.panel.hidden)render();
    toast(accepted?"ENTREGASTE · "+items[id].name:"NO SE PUDO ENTREGAR · "+items[id].name);
  }

  return {
    items, begin, add, use, open, close, shot, reload, quantity, give, room, finishGift, quick, assign, drawQuick,
    refresh(){if(!view.panel.hidden)render();},
    canReceive:weaponAllowed,
    get canJumpHigh(){return performance.now()<jumpUntil;},
    get melee() { return !!items[equippedWeapon]?.reach; },
    get hasWeapon() { return [...stock.keys()].some(id=>items[id].kind==="weapon"&&weaponAllowed(id)); },
    get armed() { return !!equippedWeapon; },
    get armor() { return role.armor + (items[equippedArmor]?.rating || 0); },
    get summary() {
      const weapon = items[equippedWeapon];
      return (weapon ? weapon.name + (weapon.ammo ? " · " + ((magazines.get(equippedWeapon)?.normal || 0)+(magazines.get(equippedWeapon)?.amplified || 0)) + "/" + (quantity(weapon.ammo)+quantity("amplified")) : "") : "Sin arma equipada") +
        " · Protección " + this.armor + " · " + quantity("medkit") + " botiquines";
    }
  };
};
