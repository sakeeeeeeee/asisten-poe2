-- Checks on the player's own laptop that PoB can be used without its window, and writes a report
-- that the player sends back. `pobhost --selftest` runs this file with the PoB folder as argument.
-- The report is in Indonesian; only its last section, with the raw errors, is meant for us.

local selftest = {}

-- Once PoB starts, stubs.lua refuses all writing through io.open. This keeps the original, which
-- only writes the report.
local openFile = io.open

local REPORT = "hasil-tes.txt"

-- The PoB version that made reference.xml. Another version may give other numbers for good reasons.
local REFERENCE_VERSION = "0.28.1"

-- An item check should not take longer, in seconds.
local TARGET_TIME = 3

-- Lua is cleaned up between two builds when it uses more than this, in kB. Builds pile up otherwise.
local MEMORY_LIMIT = 500 * 1024

-- Every character can wear a ring, and it fits at least two slots.
local RING = [[
Item Class: Rings
Rarity: Rare
Cinder Coil
Iron Ring
--------
Item Level: 41
--------
Adds 1 to 4 Physical Damage to Attacks (implicit)
--------
+30% to Fire Resistance
]]

-- ---- The report -------------------------------------------------------------

local failed = false
local results = {} -- What was tested, line by line.
local notes = {} -- What the player should know or do.
local details = {} -- Raw errors.
local buildDirs = {} -- Where builds were looked for.
local pobLog = {} -- The last lines that PoB printed.
local startTime = host.clock()
local peakMemory = 0

local function addResult(...)
	table.insert(results, table.concat({ ... }))
end

-- The same advice for several builds appears once.
local function addNote(text)
	for _, note in ipairs(notes) do
		if note == text then
			return
		end
	end
	table.insert(notes, text)
end

-- err: a string, or an error of api.lua with a message.
local function addError(name, err)
	table.insert(details, ("[%s] %s"):format(name, type(err) == "table" and err.message or tostring(err)))
end

-- Replaces the player's home folder with ~, because it usually contains the player's name.
local function hideHome(text)
	local home = (host.home() or ""):gsub("[/\\]+$", "")
	if home == "" then
		return text
	end
	-- Matches a path in upper and lower case and with either kind of slash.
	local function toPattern(path)
		return (path:gsub(".", function(char)
			if char:find("[/\\]") then
				return "[/\\]+"
			elseif char:find("%a") then
				return "[" .. char:lower() .. char:upper() .. "]"
			end
			return char:find("%d") and char or "%" .. char
		end))
	end
	text = text:gsub(toPattern(home), "~")
	-- Lua cuts off the start of a long path in its messages, maybe inside the name: "...sé/Documents".
	for i = 1, #home do
		text = text:gsub("%.%.%." .. toPattern(home:sub(i)) .. "([/\\])", "~%1")
	end
	return text
end

local function composeReport(pobDir)
	local lines = { failed and "HASIL: GAGAL" or "HASIL: LULUS", "" }
	local function add(items, prefix)
		for _, item in ipairs(items) do
			table.insert(lines, (prefix or "") .. item)
		end
	end
	add(results)
	if notes[1] then
		add({ "", "Catatan" })
		add(notes, "- ")
	end
	add({ "", "Rincian untuk pembuat program", "Folder PoB: " .. pobDir })
	add(buildDirs, "Folder build: ")
	add({
		("Sistem: %s %s, %s"):format(jit.os, jit.arch, jit.version),
		("Memori Lua: sampai %d MB"):format(peakMemory / 1024),
		("Lama tes: %d detik"):format(host.clock() - startTime),
	})
	add(details)
	if failed and pobLog[1] then
		add({ "Tulisan terakhir dari PoB:" })
		add(pobLog, "  ")
	end
	return hideHome(table.concat(lines, "\n") .. "\n")
end

local function save(text)
	local file = openFile(host.startDir .. "/" .. REPORT, "w")
	return file and file:write(text) and file:close()
end

local function measureMemory()
	local memory = collectgarbage("count")
	peakMemory = math.max(peakMemory, memory)
	return memory
end

-- Shows the player what happens now. If the program dies here, the report says so.
local function step(text)
	io.stdout:write(text, "...\n")
	io.stdout:flush()
	save(hideHome(table.concat({
		"HASIL: GAGAL",
		"",
		"Tes berhenti sebelum selesai, di langkah: " .. text,
		"",
		"Catatan",
		"- Jalankan tes ini lagi dan tunggu sampai muncul tulisan Selesai. "
			.. "Kalau berhenti di langkah yang sama, kirim laporan ini.",
		"",
	}, "\n")))
	if measureMemory() > MEMORY_LIMIT then
		collectgarbage()
	end
end

-- ---- Finding builds ---------------------------------------------------------

-- Two spellings of the same path get the same key.
local function pathKey(path)
	path = path:gsub("[/\\]+", "/")
	return jit.os == "Windows" and path:lower() or path
end

-- The folder that the player chose for builds in PoB's settings, or nil.
local function chosenBuildDir(settingsPath)
	local document = require("xml").LoadXMLFile(settingsPath)
	local root = document and document[1]
	for _, node in ipairs(type(root) == "table" and root or {}) do
		if type(node) == "table" and node.elem == "Misc" and (node.attrib.buildPath or ""):find("%S") then
			return node.attrib.buildPath
		end
	end
end

-- The folders where PoB may keep builds, whether they exist or not. An installed PoB has its
-- settings and builds in Documents, a portable one in its own folder.
function selftest.findBuildDirs(pobDir)
	local userDirs = { pobDir }
	local documents = host.documents()
	if documents then
		table.insert(userDirs, 1, documents .. "/Path of Building (PoE2)")
	end

	local dirs, seen = {}, {}
	local function add(dir)
		dir = dir:gsub("[/\\]+$", "")
		if not seen[pathKey(dir)] then
			seen[pathKey(dir)] = true
			table.insert(dirs, dir)
		end
	end
	for _, userDir in ipairs(userDirs) do
		local chosen = chosenBuildDir(userDir .. "/Settings.xml")
		if chosen then
			add(chosen)
		end
	end
	for _, userDir in ipairs(userDirs) do
		add(userDir .. "/Builds")
	end
	return dirs
end

-- Adds the build files in `dir` and two levels of folders below it to `builds`, as { name, path }.
-- seen: the files that are already in it. Returns false when the folder cannot be read.
local function addBuilds(builds, seen, dir, prefix, level)
	local entries = host.listdir(dir)
	if not entries then
		return false
	end
	table.sort(entries, function(a, b)
		return a.name < b.name
	end)
	for _, entry in ipairs(entries) do
		local path = dir .. "/" .. entry.name
		if entry.isDir then
			if level < 2 then
				addBuilds(builds, seen, path, prefix .. entry.name .. "/", level + 1)
			end
		elseif entry.name:lower():find("%.xml$") and not seen[pathKey(path)] then
			seen[pathKey(path)] = true
			table.insert(builds, { name = prefix .. entry.name:sub(1, -5), path = path })
		end
	end
	return true
end

local function findBuilds(pobDir)
	local builds, seen = {}, {}
	for _, dir in ipairs(selftest.findBuildDirs(pobDir)) do
		local before = #builds
		local exists = addBuilds(builds, seen, dir, "", 0)
		table.insert(buildDirs, dir .. (exists and (" (%d file)"):format(#builds - before) or " (tidak ada)"))
	end
	return builds
end

-- ---- Testing ----------------------------------------------------------------

-- Like pcall, but a crash comes back with its traceback. Errors of api.lua are tables.
local function try(func, ...)
	return xpcall(func, function(err)
		return type(err) == "table" and err or debug.traceback(tostring(err), 2)
	end, ...)
end

local function readFile(path)
	local file, message = io.open(path, "r")
	if not file then
		return nil, message
	end
	local text
	text, message = file:read("*a")
	file:close()
	return text, message or "the file cannot be read"
end

-- api.lua writes infinity as 1e308.
local function formatNumber(value)
	return math.abs(value) >= 1e308 and "tak-terbatas" or ("%.10g"):format(value)
end

local function describeMismatches(mismatches, limit)
	local parts = {}
	for i = 1, math.min(limit, #mismatches) do
		local mismatch = mismatches[i]
		parts[i] = ("%s PoB=%s mesin=%s"):format(mismatch.stat, formatNumber(mismatch.saved), formatNumber(mismatch.current))
	end
	if #mismatches > limit then
		table.insert(parts, ("dan %d angka lain"):format(#mismatches - limit))
	end
	return table.concat(parts, ", ")
end

-- Loads a build and compares it with the numbers that PoB saved in it. Adds the result to the
-- report and returns "same", "different", "nothing" (no numbers to compare), "skipped" or "crashed".
local function checkBuild(api, name, path)
	local xml, message = readFile(path)
	if not xml then
		addResult(name, ": dilewati (file tidak bisa dibuka)")
		addError(name, message)
		return "skipped"
	end
	local ok, info = try(api.loadBuild, xml)
	if not ok then
		addError(name, info)
		if type(info) == "table" and info.code == "bad_build" then
			addResult(name, ": dilewati (file tidak terbaca)")
			return "skipped"
		end
		addResult(name, ": PoB error saat menghitung build ini")
		return "crashed"
	end

	local compared = 0
	for _ in pairs(api.savedStats(xml)) do
		compared = compared + 1
	end
	if compared == 0 then
		addResult(name, ": tidak bisa dibandingkan (tidak ada angka dari PoB di file ini)")
		return "nothing"
	elseif info.mismatches[1] then
		addResult(name, ": beda angka, ", describeMismatches(info.mismatches, 3))
		if #info.mismatches > 3 then
			addError(name, describeMismatches(info.mismatches, #info.mismatches))
		end
		return "different"
	end
	addResult(name, (": cocok, %d angka dibandingkan"):format(compared))
	return "same"
end

-- Tries the ring on the build that is loaded now. Returns the lines for the report.
local function checkItem(api, name)
	local start = host.clock()
	local ok, result = try(api.compareItem, RING)
	local seconds = math.floor((host.clock() - start) * 10 + 0.5) / 10
	if not ok or not result.slots[1] then
		failed = true
		addError(name .. ", cek item", ok and "the ring fits no slot" or result)
		return { name .. (ok and ": ring tidak masuk ke slot mana pun" or ": PoB error saat mencoba ring") }
	end

	local time = ("%.1f"):format(seconds):gsub("%.", ",")
	local lines = { ("%s: %s detik untuk %d slot%s"):format(name, time, #result.slots,
		seconds > TARGET_TIME and (" (lebih lama dari target %d detik)"):format(TARGET_TIME) or "") }
	for _, slot in ipairs(result.slots) do
		local changes = {}
		for _, stat in ipairs({ "Life", "FireResist", "CombinedDPS" }) do
			table.insert(changes, ("%s %.0f jadi %.0f"):format(stat, slot.before[stat], slot.after[stat]))
		end
		local replaced = type(slot.replaces) == "string" and "mengganti " .. slot.replaces or "tadinya kosong"
		table.insert(lines, ("  %s (%s): %s"):format(slot.slot, replaced, table.concat(changes, ", ")))
	end
	return lines
end

local function startPob()
	step("Menyalakan Path of Building, tunggu beberapa detik")
	local stubs = dofile(host.scriptDir .. "/stubs.lua")
	local ok, err = try(stubs.boot, function(line)
		table.insert(pobLog, line)
		if #pobLog > 20 then
			table.remove(pobLog, 1)
		end
	end)
	if ok then
		addResult("Path of Building: versi ", launch.versionNumber)
		return true
	end
	failed = true
	if tostring(err):find(stubs.FIRST_RUN, 1, true) then
		addResult("Path of Building: belum pernah dibuka sejak dipasang")
		addNote("Buka Path of Building sekali, tunggu sampai selesai menyiapkan diri, lalu tutup. "
			.. "Setelah itu jalankan tes ini lagi.")
	else
		addResult("Path of Building: tidak bisa dinyalakan")
		addNote("Coba buka Path of Building seperti biasa. Kalau di sana juga error, pasang ulang, "
			.. "lalu jalankan tes ini lagi. Kalau di sana normal, kirim laporan ini.")
		addError("menyalakan PoB", err)
	end
	return false
end

local function checkReference(api)
	step("Mencocokkan build contoh")
	local status = checkBuild(api, "Build contoh", host.scriptDir .. "/../../reference.xml")
	if status == "different" and launch.versionNumber ~= REFERENCE_VERSION then
		addNote(("Build contoh dibuat dengan PoB %s, sedangkan PoB kamu versi %s. "):format(REFERENCE_VERSION, launch.versionNumber)
			.. "Selisih di build contoh jadi wajar dan tidak dihitung gagal.")
	elseif status ~= "same" then
		failed = true
	end
	return status == "same" or status == "different"
end

-- Tests the player's own builds, and an item on the first one that matches.
local function checkPlayerBuilds(api, builds, itemLines)
	if not builds[1] then
		addNote("Belum ada karakter tersimpan di PoB. Impor karaktermu di PoB, simpan, lalu jalankan tes ini lagi. "
			.. "Kalau sebenarnya sudah tersimpan, sebutkan nama foldernya saat mengirim laporan ini.")
		return
	end
	addResult("")
	addResult("Karaktermu")
	local matches = 0
	for i, build in ipairs(builds) do
		step(("Mencocokkan karakter %d dari %d: %s"):format(i, #builds, build.name))
		local status = checkBuild(api, build.name, build.path)
		if status == "same" then
			matches = matches + 1
			if matches == 1 then
				step("Mencoba ring di " .. build.name)
				for _, line in ipairs(checkItem(api, build.name)) do
					table.insert(itemLines, line)
				end
			end
		elseif status == "different" then
			failed = true
			addNote("Build yang beda angka mungkin disimpan dengan PoB versi lama. Buka build itu di PoB, simpan lagi, "
				.. "lalu jalankan tes ini lagi. Kalau masih beda, kirim laporan ini.")
		elseif status == "nothing" then
			addNote("Build yang tidak bisa dibandingkan: buka dulu di PoB, simpan lagi, lalu jalankan tes ini lagi.")
		elseif status == "skipped" then
			addNote("Kalau build yang dilewati sebenarnya bisa dibuka di PoB, sebutkan itu saat mengirim laporan ini.")
		else
			failed = true
		end
	end
	if matches == 0 then
		addNote("Belum ada karaktermu yang cocok, jadi hitungan untuk karaktermu sendiri belum terbukti.")
	end
end

local function runTests(pobDir)
	if not startPob() then
		return
	end
	local api = dofile(host.scriptDir .. "/api.lua")
	local itemLines = {}
	if checkReference(api) then
		step("Mencoba ring di build contoh")
		itemLines = checkItem(api, "Build contoh")
	end
	checkPlayerBuilds(api, findBuilds(pobDir), itemLines)

	addResult("")
	addResult("Cek item: mencoba satu ring")
	for _, line in ipairs(itemLines) do
		addResult(line)
	end
	if not itemLines[1] then
		addResult("Tidak dijalankan, karena tidak ada build yang cocok")
	end
	measureMemory()
end

local pobDir = ...
if pobDir then -- Nil when a test only wants the functions.
	local ok, err = try(runTests, pobDir)
	if not ok then
		failed = true
		addResult("Tes berhenti karena error")
		addError("tes", err)
	end

	local report = composeReport(pobDir)
	if save(report) then
		io.stdout:write("\nSelesai. HASIL: ", failed and "GAGAL" or "LULUS", "\n",
			"Laporan disimpan sebagai ", REPORT, " di folder: ", host.startDir, "\n",
			notes[1] and "Baca bagian Catatan di dalamnya, lalu kirim file itu.\n" or "Kirim file itu.\n")
	else
		io.stdout:write("\n", report, "\n",
			"Laporan tidak bisa disimpan sebagai ", REPORT, " di folder: ", host.startDir, "\n",
			"Salin tulisan di atas, lalu kirim.\n")
	end
	io.stdout:flush()
	os.exit(failed and 2 or 0)
end

return selftest
