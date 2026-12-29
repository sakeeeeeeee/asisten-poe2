-- For the reason behind a verdict: what the character would be when one line of the old or of the new item was not there.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local json = require("dkjson")
	local HITS = { "Physical", "Fire", "Cold", "Lightning", "Chaos" }
	local GROUPS = { "enchantModLines", "runeModLines", "implicitModLines", "explicitModLines" }

	-- Every line that does something, one at a time. item: a copy, because its lines are taken away and put back.
	local function withoutEach(loaded, item, slotName, before)
		local answers = setmetatable({}, { __jsontype = "array" })
		for _, group in ipairs(GROUPS) do
			local lines = item[group]
			for index = 1, #lines do
				local line = lines[index]
				-- What PoB does not understand is not in the numbers, and bonded lines only work for some characters.
				if item:CheckModLineVariant(line) and not line.extra and not line.bonded then
					table.remove(lines, index)
					item:BuildModList()
					local after = core.calculate(loaded, item, slotName, before)
					table.insert(lines, index, line)
					local hits = setmetatable({}, { __jsontype = "array" })
					for k, type in ipairs(HITS) do
						hits[k] = after.stats[type .. "MaximumHitTaken"]
					end
					table.insert(answers, { text = core.rolledText(line), dps = after.dps.value, hits = hits })
				end
			end
		end
		item:BuildModList()
		return answers
	end

	-- params.text: the new item. params.slot: like in the answer of compareItem. Null when PoB's fast calculator is not sure to be
	-- right here, or would take too long.
	function api.methods.explainItem(params)
		local loaded = core.loaded() or error({ code = "no_build", message = "load a build first" })
		local item = core.parseItem(params.text)
		local slotName = params.slot
		if slotName:match("^Jewel Socket") then
			slotName = core.jewelSlot(loaded.build, item, slotName)
		end
		local itemsTab = loaded.build.itemsTab
		local slot = slotName and itemsTab.slots[slotName]
		if not slot or not itemsTab:IsItemValidForSlot(item, slotName) then
			error({ code = "bad_slot", message = "the item does not fit in " .. tostring(params.slot) })
		end
		local worn = itemsTab.items[slot.selItemId]
		if loaded.isFull or not core.isPlain(slotName, item, worn) then
			return json.null
		end
		local before = core.describe(loaded.build, false)
		return {
			old = worn and withoutEach(loaded, core.copyOf(worn), slotName, before) or setmetatable({}, { __jsontype = "array" }),
			now = withoutEach(loaded, item, slotName, before),
		}
	end
end
