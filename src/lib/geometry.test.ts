import { describe, expect, it } from "vitest";
import { pathData, snapValue } from "./geometry";
import { overlapWarnings } from "./spaceCollision";
import { seedDocument } from "./seed";
import { documentSchema } from "./validation";
describe("editor geometry and validation",()=>{
 it("snaps positions and makes a closed path",()=>{expect(snapValue(33,true,20)).toBe(40);expect(pathData([{x:0,y:0},{x:10,y:0},{x:10,y:10}])).toContain("Z");});
 it("accepts seed data and rejects duplicate space codes",()=>{const data=seedDocument();expect(documentSchema.safeParse(data).success).toBe(true);data.blocks[1].spaceCode=data.blocks[0].spaceCode;expect(documentSchema.safeParse(data).success).toBe(false);});
 it("rejects collapsed polygon geometry",()=>{const data=seedDocument();data.blocks[0].geometry.points=[{x:0,y:0},{x:1,y:1},{x:2,y:2}];expect(documentSchema.safeParse(data).success).toBe(false);});
 it("warns about overlapping blocks",()=>{const data=seedDocument();data.blocks[1].geometry.x=data.blocks[0].geometry.x;data.blocks[1].geometry.y=data.blocks[0].geometry.y;expect(overlapWarnings(data.blocks).some(x=>x.includes("R04 overlaps F09"))).toBe(true);});
});
