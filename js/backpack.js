/* Objetos y mochila de la campaña. Los modos originales no usan este estado. */
window.createMetroBackpack = function (st, hpMax, enMax, toast, view) {
  const balance = CONFIG.metro;
  const items = {
    saber: { name: "Sable de rescate", kind: "weapon", ...balance.sable, text: "Cuerpo a cuerpo · sin munición" },
    suppressed: { name: "Pistola silenciada", kind: "weapon", ...balance.silenciada, ammo: "rounds", text: "Exclusiva de la Secretaria · R para recargar" },
    rounds: { name: "Cartuchos", kind: "material", limit: 48, text: "Munición de la pistola silenciada" },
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
    { id: "nailer", cost: { scrap: 4, circuit: 1 } },
    { id: "coil", cost: { scrap: 8, circuit: 4 } },
    { id: "cells", qty: 12, cost: { scrap: 2, circuit: 1 } },
    { id: "plates", cost: { scrap: 7, circuit: 2 } }
  ];
  const medicalRecipe = { id: "medkit", cost: { medical: balance.insumosBotiquin } };
  const stock = new Map(), magazines = new Map();
  const availableRecipes = () => workshop ? recipes : role.medic ? [medicalRecipe] : [];
  function weaponAllowed(id) { return id !== "suppressed" || role.secretary; }
  let role, equippedWeapon, equippedArmor, calibration = 0, workshop = false;
  const quantity = id => stock.get(id) || 0;
  const limit = id => (items[id].limit || 1) + (role?.capacity && items[id].limit ? role.capacity : 0);
  const room = id => Math.max(0, limit(id) - quantity(id));

  function add(id, amount = 1) {
    const accepted = Math.min(room(id), amount);
    if (accepted) stock.set(id, quantity(id) + accepted);
    return accepted;
  }

  function spend(id, amount) {
    const remaining = quantity(id) - amount;
    if (remaining > 0) stock.set(id, remaining);
    else stock.delete(id);
  }

  function begin(profession) {
    role = profession;
    add("medkit");
    if (role.medic) add("medical", balance.insumosBotiquin);
    if (role.secretary) { add("suppressed"); add("rounds", 16); }
    if (role.engineer) { add("scrap", 2); add("circuit"); }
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

  function render() {
    view.items.replaceChildren();
    view.recipes.replaceChildren();
    for (const [id, item] of Object.entries(items)) {
      const count = quantity(id);
      if (!count) continue;
      const equipped = id === equippedWeapon || id === equippedArmor;
      const material = item.kind === "material";
      const gear = item.kind === "weapon" || item.kind === "armor";
      row(view.items, item.name + (item.limit ? " · " + count + "/" + limit(id) : ""), item.text,
        equipped ? "Equipado" : gear ? "Equipar" : "Usar", material ? null : () => use(id), equipped);
    }
    if (coop?.connected) {
      for (const id of ["medkit", "nailer", "coil", "carbine", "saber", "cells", "plates"]) {
        if (quantity(id)) row(view.items, "Compartir " + items[id].name, "Compañero más cercano", "Entregar", () => give(id));
      }
    }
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
    if (weapon.ammo) {
      const count = magazines.get(equippedWeapon) || 0;
      if (!count) { toast("CARGADOR VACÍO · R PARA RECARGAR"); return null; }
      magazines.set(equippedWeapon, count - 1);
    }
    const damage = (weapon.damage + role.damage + (weapon.reach ? 0 : calibration)) *
      (role.singer ? balance.cantanteMultiplicador : 1);
    return { ...weapon, damage };
  }

  function reload() {
    const weapon = items[equippedWeapon];
    if (!weapon?.ammo) return false;
    const loaded = magazines.get(equippedWeapon) || 0;
    const amount = Math.min(weapon.magazine - loaded, quantity(weapon.ammo));
    if (!amount) { toast(loaded === weapon.magazine ? "CARGADOR LLENO" : "SIN MUNICIÓN DE RESERVA"); return false; }
    spend(weapon.ammo, amount);
    magazines.set(equippedWeapon, loaded + amount);
    st.cd[0] = Math.max(st.cd[0], .75);
    toast("ARMA RECARGADA");
    return true;
  }

  function give(id) {
    if (!coop?.give(id)) return;
    spend(id, 1);
    if (!quantity(id) && equippedWeapon === id) {
      equippedWeapon = quantity("pistol") ? "pistol" : null;
      const loaded = magazines.get(id) || 0;
      if (loaded) add(items[id].ammo, loaded);
      magazines.delete(id);
    }
    render();
  }

  function finishGift(id, accepted) {
    if (!accepted) add(id);
    if (!view.panel.hidden) render();
    toast(accepted ? "ENTREGASTE · " + items[id].name : "NO SE PUDO ENTREGAR · " + items[id].name);
  }

  return {
    items, begin, add, use, open, close, shot, reload, quantity, give, room, finishGift,
    get melee() { return !!items[equippedWeapon]?.reach; },
    get armed() { return !!equippedWeapon; },
    get armor() { return role.armor + (items[equippedArmor]?.rating || 0); },
    get summary() {
      const weapon = items[equippedWeapon];
      return (weapon ? weapon.name + (weapon.ammo ? " · " + (magazines.get(equippedWeapon) || 0) + "/" + quantity(weapon.ammo) : "") : "Sin arma equipada") +
        " · Protección " + this.armor + " · " + quantity("medkit") + " botiquines";
    }
  };
};
