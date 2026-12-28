-- Runs engine/lua/copies.lua on a made-up Windows. Arguments: the folder of the engine, and what there is at every look:
-- [{"number":1,"front":{"title":"...","class":"...","process":1},"owner":{...}}]. Prints what each look says, "-" for nothing.
local folder, looks = ...
looks = require("dkjson").decode(looks)
local now = looks[1]
local windows = {
	number = function() return now.number end,
	front = function() return now.front end,
	owner = function() return now.owner end,
	title = function(window) return window.title end,
	class = function(window) return window.class or "" end,
	process = function(window) return window.process end,
}
local poll = dofile(folder .. "/copies.lua")(windows, "Path of Exile 2")
for i = 2, #looks do
	now = looks[i]
	io.stdout:write(poll() or "-", " ")
end
