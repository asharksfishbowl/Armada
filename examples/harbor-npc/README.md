# Harbor NPC example

Mira the harbormaster and Pell the dockhand are Saltmere NPCs. They are meant to talk with a player and with each other.

1. Upload `saltmere.md`, `mira.md`, and `pell.md` to the `harbor-lore` corpus and ingest them.
2. Open `agents/harbormaster.yaml` and `agents/dockhand.yaml`. Both bind `harbor-lore` and start with `adapter: none`. The lore is three pages, and the daemon already puts it in front of the model, so both Agents deny `search_knowledge`. A small model otherwise repeats one search and says nothing. Remove that denial if the Corpus grows past `auto_inject_k` chunks.
   Mira asks a boat's name and length, then has it hold outside the mole while Pell looks. She names a berth only after someone tells her that berth is free. She does not give a clock time. The tide board has the hour.
3. To train the conversational behavior, upload `conversations.jsonl` on Training and launch a named run. A CPU smoke run cannot be promoted.
4. The served model is the BaseModel, or a promoted Adapter from a quality run. The USB carrier and the PCIe cast card cannot hold that model. The USB carrier has no PCIe edge. The PCIe cast package does not include a PCIe bitstream.
5. On Models, the rack panel estimates PCIe cards, servers, and racks from the card you enter. Conversations per card stays at 1 until you replace it with a measurement.
