"""Board-scale casting of a domain model.

An Armada Adapter sits on a BaseModel that is far too large to hardwire. Casting trains a
compact character model from the Adapter's corpus, freezes the weights to int4, and emits
the PCBWay package for the selected board.
"""
