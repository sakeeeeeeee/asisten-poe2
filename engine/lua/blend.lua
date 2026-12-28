-- For "Kenapa dia lebih sakit?": the character with some parts of another build, to see what each of them does.
-- PoB calculates every mix as a build of its own.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local json = require("dkjson")

	-- The slots that go together. What is in none of these belongs to "other".
	local SLOTS = {
		weapon = { "Weapon 1", "Weapon 2" }, helmet = { "Helmet" }, body = { "Body Armour" }, gloves = { "Gloves" }, boots = { "Boots" },
		amulet = { "Amulet" }, rings = { "Ring" }, belt = { "Belt" }, flasks = { "Flask", "Charm" },
	}

	local function partOf(slotName)
		for part, names in pairs(SLOTS) do
			for _, name in ipairs(names) do
				if slotName:sub(1, #name) == name then
					return part
				end
			end
		end
		return "other"
	end

	local function bad(message)
		error({ code = "bad_build", message = message })
	end

	local function read(xml)
		local top, message = common.xml.ParseXML(xml)
		return top and top[1] or bad(tostring(message))
	end

	local function child(node, elem, id)
		for index, one in ipairs(node or {}) do
			if type(one) == "table" and one.elem == elem and (not id or one.attrib.id == id) then
				return one, index
			end
		end
	end

	-- The one that is in use, of the item sets, trees and so on of a section. PoB numbers trees by their place.
	local function active(section, elem, attribute)
		local wanted = section and section.attrib[attribute]
		local found = child(section, elem, wanted)
		if found then
			return found
		end
		local place = 0
		for _, one in ipairs(section or {}) do
			if type(one) == "table" and one.elem == elem then
				place = place + 1
				if place == (tonumber(wanted) or 1) then
					return one
				end
			end
		end
		return child(section, elem)
	end

	-- Items of the other build get numbers that the character does not use.
	local OFFSET = 100000
	local function moved(id)
		id = tonumber(id) or 0
		return tostring(id > 0 and id + OFFSET or 0)
	end

	-- Gives everything in the other build that points at an item the new number of that item.
	local function renumber(root)
		local items = child(root, "Items")
		for _, node in ipairs(items or {}) do
			if type(node) == "table" and node.elem == "Item" then
				node.attrib.id = moved(node.attrib.id)
			elseif type(node) == "table" and node.elem == "ItemSet" then
				for _, slot in ipairs(node) do
					if type(slot) == "table" and slot.attrib and slot.attrib.itemId then
						slot.attrib.itemId = moved(slot.attrib.itemId)
					end
				end
			end
		end
		for _, spec in ipairs(child(root, "Tree") or {}) do
			for _, socket in ipairs(type(spec) == "table" and child(spec, "Sockets") or {}) do
				socket.attrib.itemId = moved(socket.attrib.itemId)
			end
		end
		for _, set in ipairs(child(root, "Skills") or {}) do
			for _, group in ipairs(type(set) == "table" and set or {}) do
				if type(group) == "table" and group.attrib and group.attrib.source then
					group.attrib.source = group.attrib.source:gsub("^Item:(%d+)", function(id)
						return "Item:" .. moved(id)
					end)
				end
			end
		end
		return root
	end

	-- wanted: set of parts that come from the other build.
	local function mix(mine, theirs, wanted)
		local root = copyTable(mine)
		local own, other = child(root, "Build"), child(theirs, "Build")
		if wanted.level then
			own.attrib.level, own.attrib.characterLevelAutoMode = other.attrib.level, "false"
		end
		local function takeSection(elem)
			local section, index = child(root, elem)
			local new = copyTable(child(theirs, elem))
			if index then
				root[index] = new
			else
				table.insert(root, new)
			end
			return section
		end
		if wanted.tree then
			takeSection("Tree")
			own.attrib.className, own.attrib.ascendClassName = other.attrib.className, other.attrib.ascendClassName
		end
		if wanted.gems then
			takeSection("Skills")
			own.attrib.mainSocketGroup = other.attrib.mainSocketGroup
		end
		if wanted.config then
			takeSection("Config")
		end
		-- All items are there, and the slots say which of them are used.
		local items, theirItems = child(root, "Items"), child(theirs, "Items")
		for _, node in ipairs(theirItems) do
			if type(node) == "table" and node.elem == "Item" then
				table.insert(items, 1, copyTable(node))
			end
		end
		local set, theirSet = active(items, "ItemSet", "activeItemSet"), active(theirItems, "ItemSet", "activeItemSet")
		local kept = { elem = "ItemSet", attrib = copyTable(set.attrib) }
		local function takeSlots(from, isTheirs)
			for _, slot in ipairs(from) do
				local name = type(slot) == "table" and (slot.elem == "Slot" and slot.attrib.name or slot.elem == "RuneSlot" and slot.attrib.slotName)
				if name and (wanted[partOf(name)] or false) == isTheirs then
					table.insert(kept, copyTable(slot))
				end
			end
		end
		takeSlots(set, false)
		takeSlots(theirSet, true)
		for index = #items, 1, -1 do
			if type(items[index]) == "table" and items[index].elem == "ItemSet" then
				table.remove(items, index)
			end
		end
		table.insert(items, kept)
		items.attrib.activeItemSet = kept.attrib.id
		if wanted.weapon then
			items.attrib.weaponSet, kept.attrib.weaponSet = theirItems.attrib.weaponSet, theirSet.attrib.weaponSet
		end
		return common.xml.ComposeXML(root)
	end

	-- Both builds as they were read the last time: the next question is almost always about the same two.
	local kept

	local function sameSkill(a, b)
		return core.isSameSkill(a or false, b or false)
	end

	-- params.xml, params.skill: the other build, and the skill in it that counts. params.mixes: for each one which parts come from it.
	function api.methods.blendBuilds(params)
		local answers = setmetatable({}, { __jsontype = "array" })
		core.aside(function(previous)
			if not previous then
				error({ code = "no_build", message = "load a build first" })
			end
			-- With the skill and the enemy written in the file, PoB only has to calculate every mix once.
			local function settled(xml, skill)
				api.loadBuild(xml, skill, previous.enemy)
				local build = core.loaded().build
				return read(build:SaveDB("Asisten PoE2")), core.currentSkill(build)
			end
			if not (kept and kept.myXml == previous.xml and kept.theirXml == params.xml and kept.enemy == previous.enemy
				and sameSkill(kept.myChoice, previous.skill) and sameSkill(kept.theirChoice, params.skill)) then
				kept = nil
				local mine, mySkill = settled(previous.xml, previous.skill)
				local theirs, theirSkill = settled(params.xml, params.skill)
				kept = {
					myXml = previous.xml, theirXml = params.xml, enemy = previous.enemy, myChoice = previous.skill, theirChoice = params.skill,
					mine = mine, mySkill = mySkill, theirs = renumber(theirs), theirSkill = theirSkill,
				}
			end
			local mine, mySkill, theirs, theirSkill = kept.mine, kept.mySkill, kept.theirs, kept.theirSkill
			for i, parts in ipairs(params.mixes) do
				local wanted = {}
				for _, part in ipairs(parts) do
					wanted[part] = true
				end
				local ok, result = pcall(function()
					local skill = wanted.gems and theirSkill or mySkill
					local build = core.openBuild(mix(mine, theirs, wanted))
					-- Items bring skills along, and then the place of the main skill is another one.
					local isThere = core.isSameSkill(core.currentSkill(build), skill) or skill and core.applySkill(build, skill) or false
					return { dps = isThere and core.pickDps(build, skill and skill.kind == "full").value or json.null, ehp = build.calcsTab.mainOutput.TotalEHP or 0 }
				end)
				answers[i] = ok and result or { error = type(result) == "table" and result.message or tostring(result) }
			end
		end)
		return answers
	end
end
